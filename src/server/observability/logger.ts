export interface LogEntry {
  level: "info" | "warn" | "error";
  message: string;
  timestamp: string;
  traceId?: string;
  context?: Record<string, unknown>;
}

export interface RequestMetricSample {
  route: string;
  status: number;
  durationMs: number;
  timestamp: number;
}

const MAX_METRIC_SAMPLES = 500;
const metricSamples: RequestMetricSample[] = [];

export function logStructured(
  level: LogEntry["level"],
  message: string,
  context?: Record<string, unknown>,
  traceId?: string
): void {
  const entry: LogEntry = {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...(traceId ? { traceId } : {}),
    ...(context ? { context } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function recordRequestMetric(sample: RequestMetricSample): void {
  metricSamples.push(sample);
  if (metricSamples.length > MAX_METRIC_SAMPLES) {
    metricSamples.shift();
  }
}

export function resetMetricsForTest(): void {
  metricSamples.length = 0;
}

export function getMetricsSnapshot(): {
  totalRequests: number;
  errorCount: number;
  errorRate: number;
  p95LatencyMs: number;
} {
  const total = metricSamples.length;
  if (total === 0) {
    return { totalRequests: 0, errorCount: 0, errorRate: 0, p95LatencyMs: 0 };
  }
  const errorCount = metricSamples.filter((s) => s.status >= 500).length;
  const sorted = [...metricSamples].map((s) => s.durationMs).sort((a, b) => a - b);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    totalRequests: total,
    errorCount,
    errorRate: Number((errorCount / total).toFixed(4)),
    p95LatencyMs: Number((sorted[p95Idx] ?? 0).toFixed(2)),
  };
}

/**
 * Lightweight OpenTelemetry-compatible span wrapper for API routes and WebSocket handlers.
 */
export async function withTraceSpan<T>(
  spanName: string,
  fn: (traceId: string) => Promise<T>,
  attributes?: Record<string, unknown>
): Promise<T> {
  const traceId = crypto.randomUUID().replace(/-/g, "");
  const start = performance.now();
  try {
    const result = await fn(traceId);
    const durationMs = performance.now() - start;
    recordRequestMetric({
      route: spanName,
      status: 200,
      durationMs,
      timestamp: Date.now(),
    });
    return result;
  } catch (err) {
    const durationMs = performance.now() - start;
    recordRequestMetric({
      route: spanName,
      status: 500,
      durationMs,
      timestamp: Date.now(),
    });
    await reportErrorToSentry(err, { spanName, traceId, ...attributes });
    throw err;
  }
}

/**
 * Sends structured error reports to Sentry when SENTRY_DSN is configured.
 */
export async function reportErrorToSentry(
  err: unknown,
  context?: Record<string, unknown>
): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  logStructured("error", message, context);

  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn) return;

  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\//, "");
    const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
    await fetch(storeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.username}`,
      },
      body: JSON.stringify({
        message,
        level: "error",
        platform: "node",
        extra: context ?? {},
      }),
    }).catch(() => {});
  } catch {
    // Ignore malformed DSN
  }
}
