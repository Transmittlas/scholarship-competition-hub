import { z } from "zod";

/** Allowed shapes of requirements.value. The operator lives inside the value (decision #1 in the contract workbook). */
export const incomeBrackets = ["below-3m", "3m-5m", "5m-10m", "above-10m"] as const;
export type IncomeBracket = (typeof incomeBrackets)[number];
export const enrollmentStatuses = ["active", "on_leave", "graduated"] as const;

const semesterNumber = z.number().int().min(1).max(14);

export const requirementInputSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("gpa"), value: z.object({ op: z.enum([">=", ">", "<=", "<"]), val: z.number().min(0).max(4) }).strict(), originalText: z.string().max(1000).default("") }),
  z.object({
    type: z.literal("semester"),
    value: z.union([
      z.object({ op: z.literal("between"), min: semesterNumber, max: semesterNumber }).strict().refine((v): boolean => v.min <= v.max, "min must not exceed max"),
      z.object({ op: z.enum([">=", "<="]), val: semesterNumber }).strict(),
    ]),
    originalText: z.string().max(1000).default(""),
  }),
  z.object({ type: z.literal("faculty"), value: z.object({ op: z.literal("in"), val: z.array(z.string().trim().min(1).max(60)).min(1).max(40) }).strict(), originalText: z.string().max(1000).default("") }),
  z.object({ type: z.literal("enrollment"), value: z.object({ op: z.literal("="), val: z.enum(enrollmentStatuses) }).strict(), originalText: z.string().max(1000).default("") }),
  z.object({ type: z.literal("income"), value: z.object({ op: z.enum(["<=", "<"]), val: z.union([z.number().positive(), z.enum(incomeBrackets)]) }).strict(), originalText: z.string().max(1000).default("") }),
  z.object({
    type: z.literal("team_size"),
    value: z.object({ op: z.literal("between"), min: z.number().int().min(1).max(50), max: z.number().int().min(1).max(50) }).strict().refine((v): boolean => v.min <= v.max, "min must not exceed max"),
    originalText: z.string().max(1000).default(""),
  }),
  z.object({ type: z.literal("free_text"), value: z.record(z.string(), z.unknown()).default({}), originalText: z.string().trim().min(1, "free_text requirements must keep the original announcement text").max(1000) }),
]);
export type RequirementInput = z.infer<typeof requirementInputSchema>;
