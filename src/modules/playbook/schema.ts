/**
 * Playbook specification (PRD section 06).
 * The ONLY thing that changes between industries. Never add industry-specific code:
 * add a general field type, trigger or action here instead.
 */
import { z } from "zod";

export const FIELD_TYPES = [
  "text", "number", "money", "select", "multi_select", "date", "phone", "email", "boolean", "file",
] as const;

/** Values the platform always provides to conditions, in addition to Playbook fields. */
export const BUILTIN_IDENTIFIERS = [
  "interested", "wrong_number", "attempts", "score", "outcome", "stage", "language",
  "hours_since_created", "call_status", "replied",
] as const;

export const TRIGGERS = [
  "created", "call.connected", "call.no_answer", "call.failed", "message.received", "message.no_reply",
  "outcome.positive", "outcome.warm", "outcome.negative", "callback.requested",
  "booking.confirmed", "booking.cancelled", "booking.no_show", "stage.changed", "goal.reached",
] as const;
/** date(<field> - 30d) / date(<field> + 2h) */
export const DATE_TRIGGER = /^date\(\s*([a-z_][a-z0-9_]*)\s*([+-])\s*(\d+)([mhd])\s*\)$/;

export const ACTIONS = [
  "call", "whatsapp_template", "whatsapp_ai", "wait", "retry_call", "assign", "notify", "move_stage",
  "set_field", "book", "schedule_callback", "send_file", "create_task", "request_approval", "webhook",
  "stop", "close_pipeline",
] as const;
export type ActionName = (typeof ACTIONS)[number];

/** Actions that need a parameter after ":" (e.g. "move_stage:Lost"). */
export const ACTIONS_NEEDING_PARAM: ActionName[] = [
  "whatsapp_template", "wait", "retry_call", "move_stage", "set_field", "book", "send_file", "webhook",
];

export const DURATION = /^(\d+)(m|h|d)$/;

/** Platform-wide calling window cap (PRD CMP-03). Playbooks may only narrow it. */
export const PLATFORM_CALL_WINDOW = { start: "09:00", end: "21:00" };

const key = z.string().regex(/^[a-z][a-z0-9_]*$/, "Use lowercase letters, numbers and _ (e.g. budget_max)");
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, e.g. 09:00");

export const fieldSchema = z.object({
  key,
  label: z.string().min(1),
  type: z.enum(FIELD_TYPES),
  options: z.array(z.string().min(1)).optional(),
  ask: z.boolean().default(false),
  question: z.string().optional(), // how the agent should ask it
  required_for_outcome: z.boolean().default(false),
  is_pii: z.boolean().default(false),
});

export const stageSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["open", "won", "lost"]).default("open"),
});

const actionRef = z.string().min(1);

export const stepSchema = z.object({
  on: z.string().min(1),
  if: z.string().optional(),
  do: z.union([actionRef, z.array(actionRef).min(1)]),
  then: actionRef.optional(),
});

export const playbookSpecSchema = z.object({
  version: z.literal(1).default(1),
  labels: z.object({
    contact: z.string().default("Lead"),
    contact_plural: z.string().optional(),
    opportunity: z.string().default("Opportunity"),
    pipeline: z.string().default("Pipeline"),
    outcomes: z.object({
      positive: z.string().default("Positive"),
      warm: z.string().default("Warm"),
      negative: z.string().default("Negative"),
    }).default({ positive: "Positive", warm: "Warm", negative: "Negative" }),
  }),
  fields: z.array(fieldSchema).default([]),
  agent: z.object({
    persona_name: z.string().min(1),
    company_name: z.string().min(1),
    voice_id: z.string().optional(), // set after an approved voice clone exists
    languages: z.array(z.enum(["en", "hi", "te", "ta", "kn", "ml", "mr", "bn", "gu"])).min(1),
    opening_line: z.string().min(1),
    tone: z.string().default("warm, polite, concise"),
    max_call_minutes: z.number().int().min(1).max(15).default(4),
  }),
  knowledge: z.object({
    document_ids: z.array(z.string()).default([]),
    fallback: z.string().default("I'll check that and send you the details on WhatsApp."),
  }).default({ document_ids: [], fallback: "I'll check that and send you the details on WhatsApp." }),
  scoring: z.object({
    positive: z.string().min(1),
    warm: z.string().min(1),
    negative: z.string().min(1),
  }),
  stages: z.array(stageSchema).min(2),
  steps: z.array(stepSchema).min(1),
  policy: z.object({
    hours: z.object({ start: hhmm, end: hhmm }).default({ start: "09:00", end: "21:00" }),
    days: z.array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])).min(1)
      .default(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]),
    purpose: z.enum(["promotional", "service", "transactional"]),
    max_attempts: z.number().int().min(1).max(10).default(3),
    cooldown_hours: z.number().min(0).max(168).default(4),
    max_call_minutes_per_opportunity: z.number().min(1).optional(),
  }),
  assignment: z.object({
    mode: z.enum(["round_robin", "by_field", "fixed", "none"]).default("round_robin"),
    field: z.string().optional(),
    user_ids: z.array(z.string()).default([]),
  }).default({ mode: "round_robin", user_ids: [] }),
  guardrails: z.object({
    never: z.array(z.string()).default([]),
    approval_needed: z.array(z.string()).default([]),
  }).default({ never: [], approval_needed: [] }),
  goal: z.object({
    type: z.enum(["target", "continuous", "recurring"]),
    target: z.number().int().min(1).optional(),
  }),
  kpis: z.array(z.string()).default([]),
});

export type PlaybookSpec = z.infer<typeof playbookSpecSchema>;
export type PlaybookSpecInput = z.input<typeof playbookSpecSchema>;
