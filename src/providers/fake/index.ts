/** In-memory fakes so the whole flow can be built and tested before real accounts are approved. */
import { randomUUID } from "node:crypto";
import type { LLMProvider, MessagingProvider, VoiceProvider } from "../types";

export class FakeVoiceProvider implements VoiceProvider {
  calls: Array<{ providerCallId: string; toE164: string; context: Record<string, unknown>; correlationId: string }> = [];
  async syncAgent({ playbookVersionId }: { playbookVersionId: string }) { return `fake-agent-${playbookVersionId}`; }
  async startCall(input: { toE164: string; context: Record<string, unknown>; correlationId: string }) {
    const providerCallId = randomUUID();
    this.calls.push({ providerCallId, ...input });
    return { providerCallId };
  }
  async parseWebhook(_h: Record<string, string>, rawBody: string) { return JSON.parse(rawBody); }
}

export class FakeMessagingProvider implements MessagingProvider {
  sent: Array<{ type: string; toE164: string; body: unknown }> = [];
  private push(type: string, toE164: string, body: unknown) {
    this.sent.push({ type, toE164, body });
    return Promise.resolve({ providerMessageId: randomUUID() });
  }
  sendTemplate(i: { toE164: string; template: string; language: string; variables: string[] }) { return this.push("template", i.toE164, i); }
  sendText(i: { toE164: string; text: string }) { return this.push("text", i.toE164, i); }
  sendMedia(i: { toE164: string; url: string }) { return this.push("media", i.toE164, i); }
  async parseWebhook(_h: Record<string, string>, rawBody: string) { return JSON.parse(rawBody); }
}

export class FakeLLMProvider implements LLMProvider {
  constructor(private reply: unknown = {}) {}
  async generateJson() { return { json: this.reply, model: "fake", inputTokens: 0, outputTokens: 0, latencyMs: 0 }; }
  async generateText() { return { text: String(this.reply), model: "fake", inputTokens: 0, outputTokens: 0, latencyMs: 0 }; }
}
