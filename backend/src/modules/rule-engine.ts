import { incomeBrackets, requirementInputSchema } from "./requirements";
import type { IncomeBracket } from "./requirements";

// M3 — rule engine. Pure functions only: no database access, no clock, no side effects (contract #5).
// A result is "met" or "not_met" only when the profile *proves* it; anything uncertain is "unknown".

export type RequirementStatus = "met" | "not_met" | "unknown";
export type Overall = "eligible" | "not_eligible" | "unknown";

export type EngineProfile = Readonly<{
  faculty: string | null;
  semester: number | null;
  gpaMin: number | null;
  gpaMax: number | null;
  incomeBracket: IncomeBracket | null;
  enrollment: string | null;
}>;
export type EngineContext = Readonly<{ teamSize: number | null }>;
export type EngineRequirement = Readonly<{ id: string; type: string; value: unknown; originalText: string }>;
export type RequirementResult = Readonly<{
  requirementId: string;
  type: string;
  label: string;
  profileValue: string;
  status: RequirementStatus;
  reason: string;
  originalText: string;
}>;
export type EligibilityResult = Readonly<{ overall: Overall; results: readonly RequirementResult[] }>;

const bracketBounds: Readonly<Record<IncomeBracket, readonly [number, number]>> = {
  "below-3m": [0, 3_000_000], "3m-5m": [3_000_000, 5_000_000], "5m-10m": [5_000_000, 10_000_000], "above-10m": [10_000_000, Number.POSITIVE_INFINITY],
};
const bracketLabels: Readonly<Record<IncomeBracket, string>> = {
  "below-3m": "below Rp3,000,000", "3m-5m": "Rp3,000,000–5,000,000", "5m-10m": "Rp5,000,000–10,000,000", "above-10m": "above Rp10,000,000",
};
const rupiah = (amount: number): string => `Rp${amount.toLocaleString("en-US")}`;
const opWords: Readonly<Record<string, string>> = { ">=": "at least", ">": "above", "<=": "at most", "<": "below" };

function result(requirement: EngineRequirement, label: string, profileValue: string, status: RequirementStatus, reason: string): RequirementResult {
  return { requirementId: requirement.id, type: requirement.type, label, profileValue, status, reason, originalText: requirement.originalText };
}

/** Compares a closed range [lo, hi] with a threshold. Returns unknown when the range straddles the threshold. */
function compareRange(lo: number, hi: number, op: ">=" | ">" | "<=" | "<", threshold: number): RequirementStatus {
  switch (op) {
    case ">=": return lo >= threshold ? "met" : hi < threshold ? "not_met" : "unknown";
    case ">": return lo > threshold ? "met" : hi <= threshold ? "not_met" : "unknown";
    case "<=": return hi <= threshold ? "met" : lo > threshold ? "not_met" : "unknown";
    case "<": return hi < threshold ? "met" : lo >= threshold ? "not_met" : "unknown";
  }
}

/** Evaluates a single requirement. A value that does not match its schema (bad data) yields "unknown" instead of a wrong answer. */
export function evaluateRequirement(requirement: EngineRequirement, profile: EngineProfile, context: EngineContext): RequirementResult {
  const parsed = requirementInputSchema.safeParse({ type: requirement.type, value: requirement.value, originalText: requirement.originalText || "x" });
  if (!parsed.success) return result(requirement, requirement.originalText || "Requirement", "—", "unknown", "This requirement could not be read automatically. Check the original announcement yourself.");
  const rule = parsed.data;

  switch (rule.type) {
    case "free_text":
      return result(requirement, requirement.originalText, "—", "unknown", "This condition cannot be checked automatically. Read the original text and decide yourself.");

    case "gpa": {
      const label = `GPA ${opWords[rule.value.op]} ${rule.value.val.toFixed(2)}`;
      if (profile.gpaMin === null || profile.gpaMax === null) return result(requirement, label, "Not provided", "unknown", "Add your GPA range to check this requirement.");
      const shown = `${profile.gpaMin.toFixed(2)}–${profile.gpaMax.toFixed(2)}`;
      const status = compareRange(profile.gpaMin, profile.gpaMax, rule.value.op, rule.value.val);
      return result(requirement, label, shown, status, status === "met" ? "Your GPA range satisfies this requirement." : status === "not_met" ? "Your GPA range does not satisfy this requirement." : "Your GPA range straddles the limit, so MATCH cannot tell. Check your exact GPA.");
    }

    case "semester": {
      const v = rule.value;
      const label = v.op === "between" ? `Semester ${v.min}–${v.max}` : `Semester ${opWords[v.op]} ${v.val}`;
      if (profile.semester === null) return result(requirement, label, "Not provided", "unknown", "Add your semester to check this requirement.");
      const met = v.op === "between" ? profile.semester >= v.min && profile.semester <= v.max : v.op === ">=" ? profile.semester >= v.val : profile.semester <= v.val;
      return result(requirement, label, String(profile.semester), met ? "met" : "not_met", `Your profile lists semester ${profile.semester}.`);
    }

    case "faculty": {
      const label = rule.value.val.join(", ");
      if (profile.faculty === null || profile.faculty.trim() === "") return result(requirement, label, "Not provided", "unknown", "Add your faculty to check this requirement.");
      const accepted = rule.value.val.some((item: string): boolean => item.trim().toLowerCase() === profile.faculty?.trim().toLowerCase());
      return result(requirement, label, profile.faculty, accepted ? "met" : "not_met", accepted ? "Your faculty is on the accepted list." : "Your faculty is outside the accepted list.");
    }

    case "enrollment": {
      const label = `Enrollment status: ${rule.value.val.replace("_", " ")}`;
      if (profile.enrollment === null) return result(requirement, label, "Not provided", "unknown", "Add your enrollment status to check this requirement.");
      const met = profile.enrollment === rule.value.val;
      return result(requirement, label, profile.enrollment.replace("_", " "), met ? "met" : "not_met", met ? "Your enrollment status matches." : "Your enrollment status does not match.");
    }

    case "income": {
      const limit = typeof rule.value.val === "number" ? rule.value.val : bracketBounds[rule.value.val][1];
      const label = `Household income ${rule.value.op === "<" ? "below" : "at most"} ${Number.isFinite(limit) ? rupiah(limit) : "no limit"} / month`;
      if (profile.incomeBracket === null) return result(requirement, label, "Not provided", "unknown", "Income is optional. Leave it empty and MATCH will ask you to check this yourself.");
      const [lo, hi] = bracketBounds[profile.incomeBracket];
      // A bracket is [lo, hi): every income in it is >= lo and < hi.
      const status: RequirementStatus = rule.value.op === "<="
        ? (hi <= limit ? "met" : lo > limit ? "not_met" : "unknown")
        : (hi <= limit ? "met" : lo >= limit ? "not_met" : "unknown");
      return result(requirement, label, bracketLabels[profile.incomeBracket], status, status === "met" ? "Your income bracket is within the limit." : status === "not_met" ? "Your income bracket is above the limit." : "Your income bracket spans the limit, so MATCH cannot tell. Check the exact amount.");
    }

    case "team_size": {
      const label = `${rule.value.min}–${rule.value.max} team members`;
      if (context.teamSize === null || context.teamSize === 0) return result(requirement, label, "Team not formed", "unknown", "Enter your team size once you know it. MATCH does not verify team membership.");
      const met = context.teamSize >= rule.value.min && context.teamSize <= rule.value.max;
      return result(requirement, label, String(context.teamSize), met ? "met" : "not_met", met ? "Your team size fits." : "Your team is too small or too large.");
    }
  }
}

export function checkEligibility(requirements: readonly EngineRequirement[], profile: EngineProfile, context: EngineContext): EligibilityResult {
  const results: readonly RequirementResult[] = requirements.map((requirement: EngineRequirement): RequirementResult => evaluateRequirement(requirement, profile, context));
  const overall: Overall = results.some((r: RequirementResult): boolean => r.status === "not_met") ? "not_eligible"
    : results.some((r: RequirementResult): boolean => r.status === "unknown") ? "unknown" : "eligible";
  return { overall, results };
}

/** GPA range options used by the frontend profile form -> numeric bounds stored in profiles.gpa_min/gpa_max. */
export const gpaRanges = {
  "below-2.75": [0, 2.74], "2.75-2.99": [2.75, 2.99], "3.00-3.24": [3.0, 3.24], "3.25-3.49": [3.25, 3.49], "3.50-4.00": [3.5, 4.0],
} as const satisfies Record<string, readonly [number, number]>;
export type GpaRangeKey = keyof typeof gpaRanges;
export const gpaRangeKeys = Object.keys(gpaRanges) as [GpaRangeKey, ...GpaRangeKey[]];

export function gpaRangeKeyFor(min: number | null, max: number | null): GpaRangeKey | null {
  if (min === null || max === null) return null;
  const match = (Object.entries(gpaRanges) as [GpaRangeKey, readonly [number, number]][]).find(([, [lo, hi]]): boolean => lo === min && hi === max);
  return match?.[0] ?? null;
}

export { incomeBrackets };
