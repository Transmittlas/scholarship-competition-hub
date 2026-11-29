import { describe, expect, it } from "vitest";
import { checkEligibility, evaluateRequirement } from "../src/modules/rule-engine";
import type { EngineProfile } from "../src/modules/rule-engine";

const base: EngineProfile = { faculty: "STEI", semester: 5, gpaMin: 3.25, gpaMax: 3.49, incomeBracket: null, enrollment: "active" };
const req = (type: string, value: unknown, originalText = "") => ({ id: "r1", type, value, originalText });
const status = (type: string, value: unknown, profile: Partial<EngineProfile> = {}, teamSize: number | null = null) =>
  evaluateRequirement(req(type, value), { ...base, ...profile }, { teamSize }).status;

describe("GPA (profile stores a range) — table in the proposal", () => {
  it("met when the lower bound of the range reaches the limit", () => expect(status("gpa", { op: ">=", val: 3 })).toBe("met"));
  it("not met when the upper bound is below the limit", () => expect(status("gpa", { op: ">=", val: 3.5 })).toBe("not_met"));
  it("unknown when the range spans the limit", () => expect(status("gpa", { op: ">=", val: 3.4 })).toBe("unknown"));
  it("unknown when not filled", () => expect(status("gpa", { op: ">=", val: 3 }, { gpaMin: null, gpaMax: null })).toBe("unknown"));
  it("handles > and <= and < correctly at the boundaries", () => {
    expect(status("gpa", { op: ">", val: 3.25 })).toBe("unknown");
    expect(status("gpa", { op: ">", val: 3.24 })).toBe("met");
    expect(status("gpa", { op: "<=", val: 3.49 })).toBe("met");
    expect(status("gpa", { op: "<", val: 3.25 })).toBe("not_met");
  });
});

describe("semester, faculty, enrollment", () => {
  it("semester range", () => {
    expect(status("semester", { op: "between", min: 3, max: 6 })).toBe("met");
    expect(status("semester", { op: "between", min: 6, max: 8 })).toBe("not_met");
    expect(status("semester", { op: "between", min: 3, max: 6 }, { semester: null })).toBe("unknown");
    expect(status("semester", { op: ">=", val: 5 })).toBe("met");
  });
  it("faculty list is case-insensitive", () => {
    expect(status("faculty", { op: "in", val: ["FTI", "stei"] })).toBe("met");
    expect(status("faculty", { op: "in", val: ["FTI"] })).toBe("not_met");
    expect(status("faculty", { op: "in", val: ["FTI"] }, { faculty: null })).toBe("unknown");
  });
  it("enrollment", () => {
    expect(status("enrollment", { op: "=", val: "active" })).toBe("met");
    expect(status("enrollment", { op: "=", val: "on_leave" })).toBe("not_met");
    expect(status("enrollment", { op: "=", val: "active" }, { enrollment: null })).toBe("unknown");
  });
});

describe("income bracket (optional field)", () => {
  it("unknown when left empty", () => expect(status("income", { op: "<=", val: 5_000_000 })).toBe("unknown"));
  it("met when the whole bracket is under the limit", () => expect(status("income", { op: "<=", val: 5_000_000 }, { incomeBracket: "3m-5m" })).toBe("met"));
  it("not met when the bracket is above the limit", () => expect(status("income", { op: "<=", val: 5_000_000 }, { incomeBracket: "above-10m" })).toBe("not_met"));
  it("unknown when the bracket spans the limit", () => expect(status("income", { op: "<=", val: 4_000_000 }, { incomeBracket: "3m-5m" })).toBe("unknown"));
  it("accepts a bracket name as limit", () => expect(status("income", { op: "<=", val: "5m-10m" }, { incomeBracket: "3m-5m" })).toBe("met"));
});

describe("team size and free text", () => {
  it("unknown until a team is formed", () => { expect(status("team_size", { op: "between", min: 3, max: 4 })).toBe("unknown"); expect(status("team_size", { op: "between", min: 3, max: 4 }, {}, 0)).toBe("unknown"); });
  it("met / not met by size", () => {
    expect(status("team_size", { op: "between", min: 3, max: 4 }, {}, 3)).toBe("met");
    expect(status("team_size", { op: "between", min: 3, max: 4 }, {}, 2)).toBe("not_met");
    expect(status("team_size", { op: "between", min: 3, max: 4 }, {}, 5)).toBe("not_met");
  });
  it("free text is always unknown and keeps the original text", () => {
    const r = evaluateRequirement(req("free_text", {}, "Active in student organizations"), base, { teamSize: null });
    expect(r.status).toBe("unknown");
    expect(r.originalText).toBe("Active in student organizations");
  });
  it("malformed stored data degrades to unknown instead of a wrong answer", () => expect(status("gpa", { nonsense: true })).toBe("unknown"));
});

describe("overall result (contract #5)", () => {
  const all = (...r: ReturnType<typeof req>[]) => checkEligibility(r.map((x, i) => ({ ...x, id: `r${i}` })), base, { teamSize: null }).overall;
  it("eligible only when nothing is unknown or not met", () => expect(all(req("gpa", { op: ">=", val: 3 }), req("semester", { op: ">=", val: 3 }))).toBe("eligible"));
  it("one not_met makes it not_eligible even with unknowns", () => expect(all(req("gpa", { op: ">=", val: 3.5 }), req("free_text", {}, "x"))).toBe("not_eligible"));
  it("unknown without not_met stays unknown", () => expect(all(req("gpa", { op: ">=", val: 3 }), req("free_text", {}, "x"))).toBe("unknown"));
  it("no requirements -> eligible", () => expect(all()).toBe("eligible"));
});
