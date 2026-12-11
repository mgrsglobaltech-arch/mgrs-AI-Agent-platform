import { describe, expect, it } from "vitest";
import { validatePlaybook } from "@/modules/playbook/validator";
import { PRESETS } from "@/modules/playbook/presets";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests mutate specs freely
type Loose = Record<string, any>;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

describe("presets (one engine, many industries)", () => {
  for (const [id, preset] of Object.entries(PRESETS)) {
    it(`${id} preset is valid`, () => {
      const r = validatePlaybook(preset.spec);
      expect(r.issues).toEqual([]);
      expect(r.ok).toBe(true);
    });
  }
});

describe("playbook validation rules", () => {
  const base = () => clone(PRESETS["real-estate"].spec) as Loose;
  const messages = (spec: unknown, ctx = {}) => validatePlaybook(spec, ctx).issues.map((i) => i.message);

  it("rejects conditions that use unknown fields", () => {
    const s = base(); s.scoring.positive = "interested && salary > 5";
    expect(messages(s)).toContain('"salary" is not a field in this Playbook');
  });
  it("rejects calling hours outside the platform cap (CMP-03)", () => {
    const s = base(); s.policy.hours = { start: "08:00", end: "22:00" };
    expect(messages(s).join()).toMatch(/within 09:00/);
  });
  it("requires won and lost stages", () => {
    const s = base(); s.stages = [{ name: "New" }, { name: "Other" }];
    expect(messages(s)).toEqual(expect.arrayContaining(["Add at least one stage of type won", "Add at least one stage of type lost"]));
  });
  it("rejects moves to stages that do not exist", () => {
    const s = base(); s.steps.push({ on: "outcome.warm", do: "move_stage:Nowhere" });
    expect(messages(s)).toContain('Stage "Nowhere" does not exist');
  });
  it("rejects unknown triggers and actions", () => {
    const s = base(); s.steps.push({ on: "lead.teleported", do: "launch_rocket" });
    expect(messages(s)).toEqual(expect.arrayContaining(['Unknown trigger "lead.teleported"', 'Unknown action "launch_rocket"']));
  });
  it("blocks unlimited call loops after no answer", () => {
    const s = base(); s.steps[1] = { on: "call.no_answer", do: "call" };
    expect(messages(s).join()).toMatch(/retry_call/);
  });
  it("checks WhatsApp templates against approved ones when publishing", () => {
    const m = messages(base(), { approvedTemplates: ["missed_call"] });
    expect(m).toContain('WhatsApp template "nurture" is not approved in this workspace');
  });
  it("requires a target number for target goals", () => {
    const s = clone(PRESETS.hiring.spec) as Loose; delete s.goal.target;
    expect(messages(s)).toContain("A target goal needs a number (e.g. 3 hires)");
  });
  it("accepts date triggers on date fields", () => {
    const s = base();
    s.fields.push({ key: "renewal_date", label: "Renewal", type: "date" });
    s.steps.push({ on: "date(renewal_date - 30d)", do: "call" });
    expect(validatePlaybook(s).ok).toBe(true);
  });
});
