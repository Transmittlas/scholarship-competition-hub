import type { RowDataPacket } from "mysql2/promise";
import { toPublicProfile } from "@/lib/auth";
import { pool } from "@/lib/db";
import type {
  EnrollmentStatus,
  IncomeBracket,
  PublicProfile,
} from "@/types/database";

export const ITB_FACULTIES = [
  { code: "STEI", name: "STEI — School of Electrical Engineering and Informatics" },
  { code: "FTI", name: "FTI — Faculty of Industrial Technology" },
  { code: "FTMD", name: "FTMD — Faculty of Mechanical and Aerospace Engineering" },
  { code: "FTSL", name: "FTSL — Faculty of Civil and Environmental Engineering" },
  { code: "FTTM", name: "FTTM — Faculty of Mining and Petroleum Engineering" },
  { code: "FITB", name: "FITB — Faculty of Earth Sciences and Technology" },
  { code: "FMIPA", name: "FMIPA — Faculty of Mathematics and Natural Sciences" },
  { code: "SITH", name: "SITH — School of Life Sciences and Technology" },
  { code: "SF", name: "SF — School of Pharmacy" },
  { code: "SAPPK", name: "SAPPK — School of Architecture, Planning and Policy Development" },
  { code: "FSRD", name: "FSRD — Faculty of Visual Art and Design" },
  { code: "SBM", name: "SBM — School of Business and Management" },
] as const;

export const ENROLLMENT_OPTIONS: ReadonlyArray<{
  value: EnrollmentStatus;
  label: string;
}> = [
  { value: "active", label: "Active" },
  { value: "leave", label: "On Leave" },
  { value: "graduated", label: "Graduated" },
];

export const INCOME_BRACKET_OPTIONS: ReadonlyArray<{
  value: IncomeBracket;
  label: string;
  hint: string;
}> = [
  { value: "low", label: "Low", hint: "Priority need-based bracket" },
  { value: "middle_low", label: "Middle-Low", hint: "Moderate-low household income" },
  { value: "middle", label: "Middle", hint: "Middle household income" },
  { value: "high", label: "High", hint: "Upper household income" },
];

export const GPA_RANGE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  min: number;
  max: number;
}> = [
  { id: "3.75-4.00", label: "3.75 – 4.00", min: 3.75, max: 4.0 },
  { id: "3.50-3.74", label: "3.50 – 3.74", min: 3.5, max: 3.74 },
  { id: "3.25-3.49", label: "3.25 – 3.49", min: 3.25, max: 3.49 },
  { id: "3.00-3.24", label: "3.00 – 3.24", min: 3.0, max: 3.24 },
  { id: "2.75-2.99", label: "2.75 – 2.99", min: 2.75, max: 2.99 },
  { id: "2.50-2.74", label: "2.50 – 2.74", min: 2.5, max: 2.74 },
  { id: "0.00-2.49", label: "Below 2.50 (0.00 – 2.49)", min: 0.0, max: 2.49 },
];

export interface ProfileUpdatePayload {
  full_name?: string;
  faculty: string | null;
  study_program: string | null;
  semester: number | null;
  gpa_min: number | null;
  gpa_max: number | null;
  enrollment: EnrollmentStatus | null;
  income_bracket: IncomeBracket | null;
}

export type ProfileValidationResult =
  | { ok: true; data: ProfileUpdatePayload }
  | { ok: false; error: string; fieldErrors: Record<string, string> };

const VALID_ENROLLMENTS = new Set<string>(["active", "leave", "graduated"]);
const VALID_INCOME_BRACKETS = new Set<string>([
  "low",
  "middle_low",
  "middle",
  "high",
]);

function normalizeOptionalString(
  raw: unknown,
  maxLength: number,
  fieldLabel: string
): { value: string | null; error?: string } {
  if (raw === null || raw === undefined) {
    return { value: null };
  }
  if (typeof raw !== "string") {
    return { value: null, error: `${fieldLabel} must be a text value.` };
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { value: null };
  }
  if (trimmed.length > maxLength) {
    return {
      value: null,
      error: `${fieldLabel} must be ${maxLength} characters or fewer.`,
    };
  }
  return { value: trimmed };
}

function parseOptionalNumber(
  raw: unknown,
  fieldLabel: string
): { value: number | null; error?: string } {
  if (raw === null || raw === undefined || raw === "") {
    return { value: null };
  }
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num)) {
    return { value: null, error: `${fieldLabel} must be a valid number.` };
  }
  return { value: num };
}

export function validateProfileUpdate(
  input: Record<string, unknown>
): ProfileValidationResult {
  const fieldErrors: Record<string, string> = {};

  let fullName: string | undefined;
  if (input.full_name !== undefined) {
    if (typeof input.full_name !== "string" || input.full_name.trim().length === 0) {
      fieldErrors.full_name = "Full name is required.";
    } else if (input.full_name.trim().length > 150) {
      fieldErrors.full_name = "Full name must be 150 characters or fewer.";
    } else {
      fullName = input.full_name.trim();
    }
  }

  const facultyResult = normalizeOptionalString(input.faculty, 100, "Faculty");
  if (facultyResult.error) {
    fieldErrors.faculty = facultyResult.error;
  }

  const studyProgramResult = normalizeOptionalString(
    input.study_program,
    100,
    "Study program"
  );
  if (studyProgramResult.error) {
    fieldErrors.study_program = studyProgramResult.error;
  }

  const semesterResult = parseOptionalNumber(input.semester, "Semester");
  let semesterValue: number | null = null;
  if (semesterResult.error) {
    fieldErrors.semester = semesterResult.error;
  } else if (semesterResult.value !== null) {
    if (
      !Number.isInteger(semesterResult.value) ||
      semesterResult.value < 1 ||
      semesterResult.value > 14
    ) {
      fieldErrors.semester = "Semester must be a whole number between 1 and 14.";
    } else {
      semesterValue = semesterResult.value;
    }
  }

  const gpaMinResult = parseOptionalNumber(input.gpa_min, "Minimum GPA");
  let gpaMinValue: number | null = null;
  if (gpaMinResult.error) {
    fieldErrors.gpa_min = gpaMinResult.error;
  } else if (gpaMinResult.value !== null) {
    if (gpaMinResult.value < 0 || gpaMinResult.value > 4) {
      fieldErrors.gpa_min = "Minimum GPA must be between 0.00 and 4.00.";
    } else {
      gpaMinValue = Math.round(gpaMinResult.value * 100) / 100;
    }
  }

  const gpaMaxResult = parseOptionalNumber(input.gpa_max, "Maximum GPA");
  let gpaMaxValue: number | null = null;
  if (gpaMaxResult.error) {
    fieldErrors.gpa_max = gpaMaxResult.error;
  } else if (gpaMaxResult.value !== null) {
    if (gpaMaxResult.value < 0 || gpaMaxResult.value > 4) {
      fieldErrors.gpa_max = "Maximum GPA must be between 0.00 and 4.00.";
    } else {
      gpaMaxValue = Math.round(gpaMaxResult.value * 100) / 100;
    }
  }

  if (
    gpaMinValue !== null &&
    gpaMaxValue !== null &&
    gpaMinValue > gpaMaxValue
  ) {
    fieldErrors.gpa_max =
      "Maximum GPA must be greater than or equal to Minimum GPA.";
  }

  let enrollmentValue: EnrollmentStatus | null = null;
  if (
    input.enrollment !== null &&
    input.enrollment !== undefined &&
    input.enrollment !== ""
  ) {
    if (
      typeof input.enrollment !== "string" ||
      !VALID_ENROLLMENTS.has(input.enrollment)
    ) {
      fieldErrors.enrollment =
        "Enrollment must be Active, On Leave, or Graduated.";
    } else {
      enrollmentValue = input.enrollment as EnrollmentStatus;
    }
  }

  let incomeBracketValue: IncomeBracket | null = null;
  if (
    input.income_bracket !== null &&
    input.income_bracket !== undefined &&
    input.income_bracket !== ""
  ) {
    if (
      typeof input.income_bracket !== "string" ||
      !VALID_INCOME_BRACKETS.has(input.income_bracket)
    ) {
      fieldErrors.income_bracket = "Invalid income bracket selection.";
    } else {
      incomeBracketValue = input.income_bracket as IncomeBracket;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: Object.values(fieldErrors)[0] ?? 'Invalid profile data',
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      ...(fullName !== undefined ? { full_name: fullName } : {}),
      faculty: facultyResult.value,
      study_program: studyProgramResult.value,
      semester: semesterValue,
      gpa_min: gpaMinValue,
      gpa_max: gpaMaxValue,
      enrollment: enrollmentValue,
      income_bracket: incomeBracketValue,
    },
  };
}

interface ProfileQueryRow extends RowDataPacket {
  id: string;
  email: string;
  full_name: string;
  role: PublicProfile["role"];
  faculty: string | null;
  study_program: string | null;
  semester: number | string | null;
  gpa_min: number | string | null;
  gpa_max: number | string | null;
  income_bracket: PublicProfile["income_bracket"];
  enrollment: PublicProfile["enrollment"];
  clash_window_days: number | string;
  created_at: Date | string;
  updated_at: Date | string;
}

export async function getProfileById(
  userId: string
): Promise<PublicProfile | null> {
  const [rows] = await pool.query<ProfileQueryRow[]>(
    `SELECT
      id,
      email,
      full_name,
      role,
      faculty,
      study_program,
      semester,
      gpa_min,
      gpa_max,
      income_bracket,
      enrollment,
      clash_window_days,
      created_at,
      updated_at
    FROM profiles
    WHERE id = ?
    LIMIT 1`,
    [userId]
  );

  if (rows.length === 0) {
    return null;
  }

  const profileRow = rows[0];
  if (!profileRow) {
    return null; // or throw new Error('Profile not found'), matching the function's return type
  }
  return toPublicProfile(profileRow);
}

export async function updateProfileById(
  userId: string,
  data: ProfileUpdatePayload
): Promise<PublicProfile | null> {
  if (data.full_name !== undefined) {
    await pool.execute(
      `UPDATE profiles
      SET
        full_name = ?,
        faculty = ?,
        study_program = ?,
        semester = ?,
        gpa_min = ?,
        gpa_max = ?,
        enrollment = ?,
        income_bracket = ?
      WHERE id = ?`,
      [
        data.full_name,
        data.faculty,
        data.study_program,
        data.semester,
        data.gpa_min,
        data.gpa_max,
        data.enrollment,
        data.income_bracket,
        userId,
      ]
    );
  } else {
    await pool.execute(
      `UPDATE profiles
      SET
        faculty = ?,
        study_program = ?,
        semester = ?,
        gpa_min = ?,
        gpa_max = ?,
        enrollment = ?,
        income_bracket = ?
      WHERE id = ?`,
      [
        data.faculty,
        data.study_program,
        data.semester,
        data.gpa_min,
        data.gpa_max,
        data.enrollment,
        data.income_bracket,
        userId,
      ]
    );
  }

  return getProfileById(userId);
}
