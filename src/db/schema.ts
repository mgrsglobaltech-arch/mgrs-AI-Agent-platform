/**
 * MGRS Platform — database schema (PRD section 05).
 *
 * Rule: no table or column is specific to one industry. Industry data lives in
 * `custom_fields` (JSONB) and is described by `field_definition`.
 *
 * Tables marked TENANT carry `workspace_id` and are protected by row-level
 * security (see src/db/rls.sql). Platform tables (partner, workspace, app_user,
 * membership, session) are only read through server code that checks access.
 */
import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  integer,
  boolean,
  numeric,
  uniqueIndex,
  index,
  pgEnum,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const workspaceId = () => uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" });

export const roleEnum = pgEnum("role", ["owner", "manager", "rep", "marketing"]);

// ───────────────────────── Platform ─────────────────────────

export const partner = pgTable("partner", {
  id: id(),
  name: text("name").notNull(),
  branding: jsonb("branding").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const workspace = pgTable("workspace", {
  id: id(),
  partnerId: uuid("partner_id").references(() => partner.id),
  name: text("name").notNull(),
  planId: text("plan_id").notNull().default("starter"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const appUser = pgTable(
  "app_user",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("app_user_email_uq").on(t.email)],
);

export const membership = pgTable(
  "membership",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
    workspaceId: workspaceId(),
    role: roleEnum("role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("membership_user_ws_uq").on(t.userId, t.workspaceId)],
);

export const session = pgTable("session", {
  id: text("id").primaryKey(), // sha256 of the cookie token
  userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
  activeWorkspaceId: uuid("active_workspace_id").references(() => workspace.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

// ───────────────────────── TENANT: CRM core ─────────────────────────

export const account = pgTable("account", {
  id: id(),
  workspaceId: workspaceId(),
  name: text("name").notNull(),
  type: text("type").notNull().default("company"), // client | branch | company
  customFields: jsonb("custom_fields").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const contact = pgTable(
  "contact",
  {
    id: id(),
    workspaceId: workspaceId(),
    accountId: uuid("account_id").references(() => account.id, { onDelete: "set null" }),
    name: text("name"),
    phoneE164: text("phone_e164"),
    email: text("email"),
    preferredLanguage: text("preferred_language"),
    status: text("status").notNull().default("active"), // active | invalid | opted_out
    statusReason: text("status_reason"),
    customFields: jsonb("custom_fields").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("contact_ws_phone_uq").on(t.workspaceId, t.phoneE164),
    index("contact_ws_email_idx").on(t.workspaceId, t.email),
  ],
);

export const playbook = pgTable("playbook", {
  id: id(),
  workspaceId: workspaceId(),
  name: text("name").notNull(),
  draftSpec: jsonb("draft_spec").$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const playbookVersion = pgTable(
  "playbook_version",
  {
    id: id(),
    workspaceId: workspaceId(),
    playbookId: uuid("playbook_id").notNull().references(() => playbook.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    spec: jsonb("spec").$type<Record<string, unknown>>().notNull(),
    voiceAgentRef: text("voice_agent_ref"),
    publishedBy: uuid("published_by").references(() => appUser.id),
    publishedAt: createdAt(),
  },
  (t) => [uniqueIndex("playbook_version_uq").on(t.playbookId, t.number)],
);

export const pipeline = pgTable("pipeline", {
  id: id(),
  workspaceId: workspaceId(),
  accountId: uuid("account_id").references(() => account.id, { onDelete: "set null" }),
  playbookId: uuid("playbook_id").notNull().references(() => playbook.id),
  name: text("name").notNull(),
  goalType: text("goal_type").notNull().default("continuous"), // target | continuous | recurring
  goalTarget: integer("goal_target"),
  status: text("status").notNull().default("draft"), // draft | active | paused | closed
  intakeKey: text("intake_key").notNull(), // secret used by form/webhook intake URLs
  createdAt: createdAt(),
});

export const opportunity = pgTable(
  "opportunity",
  {
    id: id(),
    workspaceId: workspaceId(),
    contactId: uuid("contact_id").notNull().references(() => contact.id, { onDelete: "cascade" }),
    pipelineId: uuid("pipeline_id").notNull().references(() => pipeline.id, { onDelete: "cascade" }),
    playbookVersionId: uuid("playbook_version_id").references(() => playbookVersion.id),
    stage: text("stage").notNull(),
    outcome: text("outcome"),
    score: integer("score"),
    scoreReason: text("score_reason"),
    ownerUserId: uuid("owner_user_id").references(() => appUser.id),
    state: text("state").notNull().default("active"), // active | waiting | paused | completed | stopped
    currentStep: text("current_step"),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    sourceAttribution: jsonb("source_attribution").$type<Record<string, unknown>>().notNull().default({}),
    customFields: jsonb("custom_fields").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("opportunity_pipeline_stage_idx").on(t.pipelineId, t.stage),
    index("opportunity_next_run_idx").on(t.nextRunAt),
  ],
);

export const fieldDefinition = pgTable(
  "field_definition",
  {
    id: id(),
    workspaceId: workspaceId(),
    key: text("key").notNull(),
    label: text("label").notNull(),
    type: text("type").notNull(),
    options: jsonb("options").$type<string[]>(),
    isPii: boolean("is_pii").notNull().default(false),
    playbookId: uuid("playbook_id").references(() => playbook.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("field_def_uq").on(t.workspaceId, t.playbookId, t.key)],
);

// ───────────────────────── TENANT: engine & events ─────────────────────────

export const inboundEvent = pgTable(
  "inbound_event",
  {
    id: id(),
    workspaceId: workspaceId(),
    source: text("source").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: createdAt(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    error: text("error"),
  },
  (t) => [uniqueIndex("inbound_event_idem_uq").on(t.workspaceId, t.source, t.idempotencyKey)],
);

export const event = pgTable(
  "event",
  {
    id: id(),
    workspaceId: workspaceId(),
    opportunityId: uuid("opportunity_id").references(() => opportunity.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id").references(() => contact.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("event_opp_idx").on(t.opportunityId, t.createdAt)],
);

export const stepRun = pgTable(
  "step_run",
  {
    id: id(),
    workspaceId: workspaceId(),
    opportunityId: uuid("opportunity_id").notNull().references(() => opportunity.id, { onDelete: "cascade" }),
    stepKey: text("step_key").notNull(),
    attempt: integer("attempt").notNull(),
    status: text("status").notNull(), // running | done | failed
    error: text("error"),
    startedAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("step_run_uq").on(t.opportunityId, t.stepKey, t.attempt)],
);

// ───────────────────────── TENANT: compliance, usage, audit ─────────────────────────

export const consentRecord = pgTable("consent_record", {
  id: id(),
  workspaceId: workspaceId(),
  contactId: uuid("contact_id").notNull().references(() => contact.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(), // promotional | service | transactional
  channel: text("channel").notNull(), // voice | whatsapp | email | all
  source: text("source").notNull(),
  proof: jsonb("proof").$type<Record<string, unknown>>().notNull().default({}),
  grantedAt: createdAt(),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
});

export const integration = pgTable("integration", {
  id: id(),
  workspaceId: workspaceId(),
  type: text("type").notNull(), // meta_page | waba | omnidim
  status: text("status").notNull().default("pending"),
  credentialsEncrypted: text("credentials_encrypted"),
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const usageRecord = pgTable(
  "usage_record",
  {
    id: id(),
    workspaceId: workspaceId(),
    period: text("period").notNull(), // YYYY-MM
    metric: text("metric").notNull(), // lead | voice_min | wa_marketing | wa_utility | wa_service | ai_tokens
    quantity: numeric("quantity").notNull().default("0"),
    unitCost: numeric("unit_cost"),
  },
  (t) => [uniqueIndex("usage_uq").on(t.workspaceId, t.period, t.metric)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    workspaceId: workspaceId(),
    actorUserId: uuid("actor_user_id"),
    action: text("action").notNull(),
    target: text("target"),
    before: jsonb("before"),
    after: jsonb("after"),
    ip: text("ip"),
    at: createdAt(),
  },
  (t) => [index("audit_ws_at_idx").on(t.workspaceId, t.at)],
);

/** Every table protected by row-level security. Keep in sync with rls.sql (a test checks this). */
export const TENANT_TABLES = [
  "account",
  "contact",
  "playbook",
  "playbook_version",
  "pipeline",
  "opportunity",
  "field_definition",
  "inbound_event",
  "event",
  "step_run",
  "consent_record",
  "integration",
  "usage_record",
  "audit_log",
] as const;
