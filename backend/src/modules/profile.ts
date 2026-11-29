import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Ctx } from "../app";
import type { Queryable } from "../db/db";
import { requireSession } from "../lib/session";
import { enrollmentStatuses, incomeBrackets } from "./requirements";
import type { IncomeBracket } from "./requirements";
import { gpaRangeKeyFor, gpaRangeKeys, gpaRanges } from "./rule-engine";
import type { EngineProfile } from "./rule-engine";

// M1 — student profile. Contract #1: empty fields come back as null, never as a default.

type ProfileRow = {
  full_name: string | null; study_program: string | null; faculty: string | null; entry_year: number | null; semester: number | null;
  gpa_min: string | null; gpa_max: string | null; income_bracket: IncomeBracket | null; enrollment: string | null; clash_window_days: number;
  remind_7: boolean; remind_3: boolean; remind_1: boolean; notes: string;
};

const columns = "full_name, study_program, faculty, entry_year, semester, gpa_min, gpa_max, income_bracket, enrollment, clash_window_days, remind_7, remind_3, remind_1, notes";

export type StoredProfile = Readonly<{
  fullName: string | null; studyProgram: string | null; faculty: string | null; entryYear: number | null; semester: number | null;
  gpaRange: string | null; gpaMin: number | null; gpaMax: number | null; incomeBracket: IncomeBracket | null; enrollment: string | null; clashWindowDays: number;
}>;

function toProfile(row: ProfileRow): StoredProfile {
  const gpaMin: number | null = row.gpa_min === null ? null : Number(row.gpa_min);
  const gpaMax: number | null = row.gpa_max === null ? null : Number(row.gpa_max);
  return {
    fullName: row.full_name, studyProgram: row.study_program, faculty: row.faculty, entryYear: row.entry_year, semester: row.semester,
    gpaRange: gpaRangeKeyFor(gpaMin, gpaMax), gpaMin, gpaMax, incomeBracket: row.income_bracket, enrollment: row.enrollment, clashWindowDays: row.clash_window_days,
  };
}

/** Contract #1 — getProfile(userId). Creates the empty row on first use so every student always has one. */
export async function getProfile(db: Queryable, userId: string): Promise<StoredProfile> {
  await db.query("insert into profiles (user_id) values ($1) on conflict do nothing", [userId]);
  const found = await db.query<ProfileRow>(`select ${columns} from profiles where user_id = $1`, [userId]);
  return toProfile(found.rows[0]!);
}

export function toEngineProfile(profile: StoredProfile): EngineProfile {
  return { faculty: profile.faculty, semester: profile.semester, gpaMin: profile.gpaMin, gpaMax: profile.gpaMax, incomeBracket: profile.incomeBracket, enrollment: profile.enrollment };
}

const blankToNull = <T extends z.ZodType>(schema: T) => z.preprocess((value: unknown): unknown => (value === "" ? null : value), schema.nullable());

const profileInput = z.object({
  fullName: z.string().trim().min(1).max(120),
  studyProgram: z.string().trim().min(1).max(120),
  faculty: z.string().trim().min(1).max(60),
  entryYear: z.number().int().min(2000).max(2100),
  semester: z.number().int().min(1).max(14),
  gpaRange: blankToNull(z.enum(gpaRangeKeys)),
  incomeRange: blankToNull(z.enum(incomeBrackets)).optional(),
  enrollment: blankToNull(z.enum(enrollmentStatuses)).optional(),
  clashWindowDays: z.number().int().min(0).max(30).optional(),
}).strict();

export function registerProfileRoutes(app: FastifyInstance, ctx: Ctx): void {
  app.get("/me/profile", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    return { profile: await getProfile(ctx.db, session.userId) };
  });

  /** Full update of the profile form. `gpaRange`/`incomeRange` accept "" (= "Prefer not to say") and are stored as null. */
  app.put("/me/profile", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const input = profileInput.parse(request.body);
    const [gpaMin, gpaMax] = input.gpaRange === null ? [null, null] : gpaRanges[input.gpaRange];
    await getProfile(ctx.db, session.userId);
    await ctx.db.query(
      `update profiles set full_name = $2, study_program = $3, faculty = $4, entry_year = $5, semester = $6, gpa_min = $7, gpa_max = $8,
         income_bracket = $9, enrollment = coalesce($10::enrollment_status, enrollment), clash_window_days = coalesce($11, clash_window_days), updated_at = now() where user_id = $1`,
      [session.userId, input.fullName, input.studyProgram, input.faculty, input.entryYear, input.semester, gpaMin, gpaMax, input.incomeRange ?? null, input.enrollment ?? null, input.clashWindowDays ?? null],
    );
    return { profile: await getProfile(ctx.db, session.userId) };
  });

  app.get("/me/settings", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    await getProfile(ctx.db, session.userId);
    const found = await ctx.db.query<ProfileRow>(`select ${columns} from profiles where user_id = $1`, [session.userId]);
    const row = found.rows[0]!;
    return { reminders: { sevenDays: row.remind_7, threeDays: row.remind_3, oneDay: row.remind_1 }, clashWindowDays: row.clash_window_days, notes: row.notes };
  });

  app.put("/me/reminders", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const input = z.object({ sevenDays: z.boolean(), threeDays: z.boolean(), oneDay: z.boolean() }).strict().parse(request.body);
    await getProfile(ctx.db, session.userId);
    await ctx.db.query("update profiles set remind_7 = $2, remind_3 = $3, remind_1 = $4 where user_id = $1", [session.userId, input.sevenDays, input.threeDays, input.oneDay]);
    return { reminders: input };
  });

  app.put("/me/notes", async (request) => {
    const session = await requireSession(ctx, request, ["student"]);
    const input = z.object({ notes: z.string().max(20_000) }).strict().parse(request.body);
    await getProfile(ctx.db, session.userId);
    await ctx.db.query("update profiles set notes = $2 where user_id = $1", [session.userId, input.notes]);
    return { notes: input.notes };
  });
}
