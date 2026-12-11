/**
 * Provider interfaces (PRD section 09). The rest of the code only talks to these,
 * so OmniDimension, Meta or the AI model can be swapped without touching modules.
 * Each has a Fake implementation used in tests and local development.
 */
import type { PlaybookSpec } from "@/modules/playbook/schema";

export type CallOutcome =
  | "connected" | "no_answer" | "busy" | "voicemail" | "failed" | "wrong_number" | "callback_requested" | "opted_out";

export interface VoiceProvider {
  /** Create or update the voice agent for a published Playbook version. Returns the provider's agent id. */
  syncAgent(input: { workspaceId: string; playbookVersionId: string; spec: PlaybookSpec; instructions: string }): Promise<string>;
  startCall(input: {
    agentRef: string; toE164: string; fromPurpose: "promotional" | "service" | "transactional";
    context: Record<string, unknown>; correlationId: string;
  }): Promise<{ providerCallId: string }>;
  /** Turn a provider webhook into our shape. Must reject unsigned/invalid requests. */
  parseWebhook(headers: Record<string, string>, rawBody: string): Promise<{
    providerCallId: string; correlationId?: string; outcome: CallOutcome; durationSeconds: number;
    transcript?: string; recordingUrl?: string; extracted?: Record<string, unknown>;
  }>;
}

export interface MessagingProvider {
  sendTemplate(input: { toE164: string; template: string; language: string; variables: string[] }): Promise<{ providerMessageId: string }>;
  sendText(input: { toE164: string; text: string }): Promise<{ providerMessageId: string }>;
  sendMedia(input: { toE164: string; url: string; filename?: string; caption?: string }): Promise<{ providerMessageId: string }>;
  parseWebhook(headers: Record<string, string>, rawBody: string): Promise<Array<
    | { kind: "message"; providerMessageId: string; fromE164: string; text?: string; mediaId?: string; at: Date }
    | { kind: "status"; providerMessageId: string; status: "sent" | "delivered" | "read" | "failed"; category?: string }
  >>;
}

export interface LLMProvider {
  /** Structured output: the result must match `schemaName`'s shape; callers validate with Zod. */
  generateJson(input: { task: string; system: string; prompt: string; maxTokens?: number }): Promise<{
    json: unknown; model: string; inputTokens: number; outputTokens: number; latencyMs: number;
  }>;
  generateText(input: { task: string; system: string; messages: { role: "user" | "assistant"; content: string }[]; maxTokens?: number }): Promise<{
    text: string; model: string; inputTokens: number; outputTokens: number; latencyMs: number;
  }>;
}
