/**
 * Playbook validation (PRD section 06 "validation rules", PBK-03).
 * Returns plain-language problems an Owner can fix, never a stack trace.
 */
import {
  ACTIONS, ACTIONS_NEEDING_PARAM, BUILTIN_IDENTIFIERS, DATE_TRIGGER, DURATION, PLATFORM_CALL_WINDOW,
  TRIGGERS, playbookSpecSchema, type ActionName, type PlaybookSpec,
} from "./schema";
import { ConditionError, identifiers, parseCondition } from "./conditions";

export type ValidationIssue = { path: string; message: string };
export type ValidationResult =
  | { ok: true; spec: PlaybookSpec; issues: [] }
  | { ok: false; spec?: PlaybookSpec; issues: ValidationIssue[] };

export type ValidationContext = {
  /** Names of WhatsApp templates approved for this workspace. Omit to skip the check (drafts). */
  approvedTemplates?: string[];
  /** Resource names that can be booked. Omit to skip the check. */
  resources?: string[];
  /** Knowledge/brochure file keys available. Omit to skip the check. */
  files?: string[];
};

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function parseAction(ref: string): { name: string; param?: string } {
  const i = ref.indexOf(":");
  return i < 0 ? { name: ref } : { name: ref.slice(0, i), param: ref.slice(i + 1) };
}

export function validatePlaybook(input: unknown, ctx: ValidationContext = {}): ValidationResult {
  const parsed = playbookSpecSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    };
  }
  const spec = parsed.data;
  const issues: ValidationIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });

  // Fields
  const fieldKeys = new Set<string>();
  spec.fields.forEach((f, i) => {
    if (fieldKeys.has(f.key)) add(`fields.${i}.key`, `Field "${f.key}" is defined twice`);
    fieldKeys.add(f.key);
    if ((f.type === "select" || f.type === "multi_select") && !f.options?.length) {
      add(`fields.${i}.options`, `Field "${f.key}" is a choice list but has no options`);
    }
    if ((BUILTIN_IDENTIFIERS as readonly string[]).includes(f.key)) {
      add(`fields.${i}.key`, `"${f.key}" is a built-in name; choose another field key`);
    }
  });

  const known = new Set<string>([...fieldKeys, ...BUILTIN_IDENTIFIERS, "positive", "warm", "negative"]);
  const checkCondition = (path: string, src: string) => {
    try {
      const unknown = [...identifiers(parseCondition(src))].filter((n) => !known.has(n.split(".")[0]));
      for (const n of unknown) add(path, `"${n}" is not a field in this Playbook`);
    } catch (e) {
      add(path, e instanceof ConditionError ? e.message : "Condition could not be read");
    }
  };

  // Scoring
  (["positive", "warm", "negative"] as const).forEach((k) => checkCondition(`scoring.${k}`, spec.scoring[k]));

  // Stages
  const stageNames = new Set<string>();
  spec.stages.forEach((s, i) => {
    if (stageNames.has(s.name)) add(`stages.${i}.name`, `Stage "${s.name}" is listed twice`);
    stageNames.add(s.name);
  });
  if (!spec.stages.some((s) => s.type === "won")) add("stages", "Add at least one stage of type won");
  if (!spec.stages.some((s) => s.type === "lost")) add("stages", "Add at least one stage of type lost");

  // Policy: platform calling-window cap
  const { start, end } = spec.policy.hours;
  if (toMinutes(start) >= toMinutes(end)) add("policy.hours", "Calling hours must start before they end");
  if (toMinutes(start) < toMinutes(PLATFORM_CALL_WINDOW.start) || toMinutes(end) > toMinutes(PLATFORM_CALL_WINDOW.end)) {
    add("policy.hours", `Calling hours must stay within ${PLATFORM_CALL_WINDOW.start}–${PLATFORM_CALL_WINDOW.end}`);
  }

  // Goal
  if (spec.goal.type === "target" && !spec.goal.target) add("goal.target", "A target goal needs a number (e.g. 3 hires)");

  // Assignment
  if (spec.assignment.mode === "by_field" && (!spec.assignment.field || !fieldKeys.has(spec.assignment.field))) {
    add("assignment.field", "Choose which field decides the assignment");
  }

  // Steps
  let hasCreated = false;
  spec.steps.forEach((step, i) => {
    const base = `steps.${i}`;
    if (step.on === "created") hasCreated = true;
    const dateTrig = DATE_TRIGGER.exec(step.on);
    if (dateTrig) {
      if (!fieldKeys.has(dateTrig[1])) add(`${base}.on`, `Date trigger uses unknown field "${dateTrig[1]}"`);
    } else if (!(TRIGGERS as readonly string[]).includes(step.on)) {
      add(`${base}.on`, `Unknown trigger "${step.on}"`);
    }
    if (step.if) checkCondition(`${base}.if`, step.if);

    const refs = [...(Array.isArray(step.do) ? step.do : [step.do]), ...(step.then ? [step.then] : [])];
    refs.forEach((ref) => {
      const { name, param } = parseAction(ref);
      if (!(ACTIONS as readonly string[]).includes(name)) { add(`${base}.do`, `Unknown action "${name}"`); return; }
      const action = name as ActionName;
      if (ACTIONS_NEEDING_PARAM.includes(action) && !param) add(`${base}.do`, `"${name}" needs a value after ":"`);
      if ((action === "wait" || action === "retry_call") && param && !DURATION.test(param)) {
        add(`${base}.do`, `"${ref}": use a duration like 30m, 3h or 2d`);
      }
      if (action === "move_stage" && param && !stageNames.has(param)) add(`${base}.do`, `Stage "${param}" does not exist`);
      if (action === "set_field" && param && !fieldKeys.has(param.split("=")[0])) add(`${base}.do`, `Field "${param.split("=")[0]}" does not exist`);
      if (action === "whatsapp_template" && param && ctx.approvedTemplates && !ctx.approvedTemplates.includes(param)) {
        add(`${base}.do`, `WhatsApp template "${param}" is not approved in this workspace`);
      }
      if (action === "book" && param && ctx.resources && !ctx.resources.includes(param)) add(`${base}.do`, `Resource "${param}" does not exist`);
      if (action === "send_file" && param && ctx.files && !ctx.files.includes(param)) add(`${base}.do`, `File "${param}" has not been uploaded`);
      if (action === "close_pipeline" && spec.goal.type !== "target") add(`${base}.do`, "close_pipeline only fits a target goal");
    });

    // Loop guard: a step reacting to its own outcome must wait, and retries are capped by policy.max_attempts.
    if (step.on === "call.no_answer" && refs.some((r) => parseAction(r).name === "call")) {
      add(`${base}.do`, 'Use "retry_call:<delay>" (not "call") after no answer, so retries are limited');
    }
  });
  if (!hasCreated && !spec.steps.some((s) => DATE_TRIGGER.test(s.on))) {
    add("steps", 'Add a step that runs when a new contact arrives (on: "created")');
  }

  return issues.length ? { ok: false, spec, issues } : { ok: true, spec, issues: [] };
}
