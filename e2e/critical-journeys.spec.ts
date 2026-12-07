import { expect, test } from "@playwright/test";

test.describe("Quality, Observability & Security Hardening (M20)", () => {
  test("health, metrics, security headers, and workspace plan endpoint respond cleanly", async ({
    page,
  }) => {
    // 1. Health check & security headers
    const healthRes = await page.request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const health = (await healthRes.json()) as { status: string; db: string };
    expect(health.status).toBe("ok");
    expect(health.db).toBe("connected");

    const headers = healthRes.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("default-src 'self'");

    // 2. Metrics endpoint
    const metricsRes = await page.request.get("/api/metrics");
    expect(metricsRes.status()).toBe(200);
    const metrics = (await metricsRes.json()) as {
      totalRequests: number;
      errorRate: number;
      p95LatencyMs: number;
    };
    expect(typeof metrics.p95LatencyMs).toBe("number");
    expect(typeof metrics.errorRate).toBe("number");

    // 3. Sign up and check workspace plan limits & usage
    const email = `m20-${Date.now()}@example.com`;
    await page.goto("/sign-in");
    await page.getByTestId("email-input").fill(email);
    await page.getByRole("button", { name: "Continue with Email" }).click();
    await expect(page.getByTestId("magic-link-sent")).toBeVisible();

    const mlRes = await page.request.get(`/api/dev/magic-link?email=${encodeURIComponent(email)}`);
    expect(mlRes.ok()).toBeTruthy();
    const { url } = (await mlRes.json()) as { url: string };
    await page.goto(url);

    await page.waitForURL("**/onboarding");
    await page.getByTestId("workspace-name-input").fill("Prod Ready Space");
    await page.getByTestId("create-workspace-submit").click();
    await page.waitForURL(/\/w\/[0-9a-f-]+$/);
    const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;

    const planRes = await page.request.get(`/api/workspaces/${workspaceId}/plan`);
    expect(planRes.status()).toBe(200);
    const plan = (await planRes.json()) as {
      limits: { id: string; maxPages: number };
      usage: { members: number };
    };
    expect(plan.limits.id).toBe("free");
    expect(plan.limits.maxPages).toBe(1000);
    expect(plan.usage.members).toBe(1);
  });
});
