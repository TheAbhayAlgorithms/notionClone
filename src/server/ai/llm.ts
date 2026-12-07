import { db } from "@/lib/db";
import { checkAiRateLimit } from "@/lib/ai";
import { ForbiddenError } from "@/server/errors";

export interface LlmGenerateOptions {
  prompt: string;
  systemPrompt?: string;
  maxTokens?: number;
}

export interface LlmProvider {
  readonly name: string;
  generate(options: LlmGenerateOptions): Promise<{ text: string; tokensUsed: number }>;
  stream(options: LlmGenerateOptions): AsyncGenerator<string>;
}

/**
 * Anthropic Claude API provider (active when ANTHROPIC_API_KEY is configured).
 */
export class AnthropicLlmProvider implements LlmProvider {
  readonly name = "anthropic";
  constructor(private readonly apiKey: string) {}

  async generate(options: LlmGenerateOptions): Promise<{ text: string; tokensUsed: number }> {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? "claude-3-5-sonnet-latest",
        max_tokens: options.maxTokens ?? 512,
        system: options.systemPrompt,
        messages: [{ role: "user", content: options.prompt }],
      }),
    });

    if (!res.ok) {
      throw new Error(`Anthropic API error: HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text =
      data.content
        ?.filter((c) => c.type === "text" && typeof c.text === "string")
        .map((c) => c.text)
        .join("") ?? "";
    const tokensUsed =
      (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0) ||
      Math.ceil(text.length / 4);
    return { text, tokensUsed };
  }

  async *stream(options: LlmGenerateOptions): AsyncGenerator<string> {
    const { text } = await this.generate(options);
    const words = text.split(/(\s+)/);
    for (const w of words) {
      if (w) yield w;
    }
  }
}

/**
 * Deterministic local/test provider used when ANTHROPIC_API_KEY is absent or AI_PROVIDER=mock.
 */
export class MockLlmProvider implements LlmProvider {
  readonly name = "mock";

  async generate(options: LlmGenerateOptions): Promise<{ text: string; tokensUsed: number }> {
    const p = options.prompt;
    let text = "";
    if (/improve writing/i.test(p)) {
      text = p.replace(/^[\s\S]*?:\s*/, "").trim() + " (refined for clarity and conciseness).";
    } else if (/fix grammar/i.test(p)) {
      text = p.replace(/^[\s\S]*?:\s*/, "").trim();
    } else if (/shorten/i.test(p)) {
      const body = p.replace(/^[\s\S]*?:\s*/, "").trim();
      text = body.split(/\s+/).slice(0, 8).join(" ");
    } else if (/expand/i.test(p)) {
      const body = p.replace(/^[\s\S]*?:\s*/, "").trim();
      text = `${body} — expanded with supporting context and actionable next steps.`;
    } else if (/summarize/i.test(p)) {
      const body = p.replace(/^[\s\S]*?:\s*/, "").trim();
      text = `Summary: ${body.slice(0, 140)}${body.length > 140 ? "..." : ""}`;
    } else if (/action items/i.test(p)) {
      text = "- [ ] Review key findings\n- [ ] Share follow-up with team";
    } else if (/outline/i.test(p)) {
      text = "1. Overview\n2. Key Points\n3. Next Steps";
    } else if (/translate/i.test(p)) {
      const body = p.replace(/^[\s\S]*?:\s*/, "").trim();
      text = `[Translated] ${body}`;
    } else if (/context:/i.test(p)) {
      const lines = p
        .split("\n")
        .filter((l) => l.startsWith("- ["))
        .slice(0, 2);
      text =
        lines.length > 0
          ? `Based on workspace pages: ${lines.join(" ")}`
          : "No accessible workspace pages matched your question.";
    } else {
      const clean = p.replace(/^[\s\S]*?:\s*/, "").trim();
      text = `AI response: ${clean.slice(0, 160)}`;
    }

    return { text, tokensUsed: Math.max(12, Math.ceil((p.length + text.length) / 4)) };
  }

  async *stream(options: LlmGenerateOptions): AsyncGenerator<string> {
    const { text } = await this.generate(options);
    const chunks = text.split(/(\s+)/);
    for (const chunk of chunks) {
      if (chunk) yield chunk;
    }
  }
}

export function getDefaultLlmProvider(): LlmProvider {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (apiKey && process.env.AI_PROVIDER !== "mock") {
    return new AnthropicLlmProvider(apiKey);
  }
  return new MockLlmProvider();
}

async function assertAiAllowed(workspaceId: string, userId: string): Promise<void> {
  if (process.env.AI_DISABLED === "true") {
    throw new ForbiddenError("AI features are disabled by system kill switch");
  }

  const ws = await db.workspace.findUnique({
    where: { id: workspaceId },
    select: { aiEnabled: true },
  });
  if (ws && !ws.aiEnabled) {
    throw new ForbiddenError("AI features are disabled for this workspace");
  }

  const rate = checkAiRateLimit(userId, workspaceId);
  if (!rate.allowed) {
    throw new ForbiddenError(rate.reason ?? "AI rate limit exceeded");
  }
}

export async function generateAiText(
  workspaceId: string,
  userId: string,
  action: string,
  options: LlmGenerateOptions,
  provider: LlmProvider = getDefaultLlmProvider()
): Promise<{ text: string; provider: string; tokensUsed: number }> {
  await assertAiAllowed(workspaceId, userId);
  const res = await provider.generate(options);

  void db.aiUsageLog
    .create({
      data: {
        workspaceId,
        userId,
        provider: provider.name,
        action,
        tokensUsed: res.tokensUsed,
      },
    })
    .catch(() => {});

  return { text: res.text, provider: provider.name, tokensUsed: res.tokensUsed };
}

export async function* streamAiText(
  workspaceId: string,
  userId: string,
  action: string,
  options: LlmGenerateOptions,
  provider: LlmProvider = getDefaultLlmProvider()
): AsyncGenerator<string> {
  await assertAiAllowed(workspaceId, userId);
  let totalChars = 0;
  for await (const chunk of provider.stream(options)) {
    totalChars += chunk.length;
    yield chunk;
  }
  const tokensUsed = Math.max(10, Math.ceil((options.prompt.length + totalChars) / 4));
  void db.aiUsageLog
    .create({
      data: {
        workspaceId,
        userId,
        provider: provider.name,
        action,
        tokensUsed,
      },
    })
    .catch(() => {});
}
