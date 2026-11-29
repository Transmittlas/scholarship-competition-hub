import { cookies } from 'next/headers';
import { jwtVerify } from 'jose';
import type { RowDataPacket } from 'mysql2/promise';
import { getDbPool } from '@/lib/db';
import type {
  EnrollmentStatus,
  IncomeBracket,
  PublicProfile,
  UserRole,
} from '@/types/database';

const SESSION_COOKIE_NAMES = [
  'session',
  'auth_token',
  'match_session',
  'token',
] as const;

interface ProfileRow extends RowDataPacket {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  faculty: string | null;
  study_program: string | null;
  semester: number | null;
  gpa_min: string | number | null;
  gpa_max: string | number | null;
  income_bracket: IncomeBracket | null;
  enrollment: EnrollmentStatus | null;
  clash_window_days: number | string;
  created_at: Date | string;
  updated_at: Date | string;
}

function toNullableNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function extractUserIdFromPayload(payload: Record<string, unknown>): string | null {
  const candidates = [payload.userId, payload.sub, payload.id];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

export async function getSessionUserId(): Promise<string | null> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return null;
  }

  const cookieStore = await cookies();
  let token: string | undefined;

  for (const cookieName of SESSION_COOKIE_NAMES) {
    const value = cookieStore.get(cookieName)?.value;
    if (value) {
      token = value;
      break;
    }
  }

  if (!token) {
    return null;
  }

  try {
    const encodedSecret = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, encodedSecret);
    return extractUserIdFromPayload(payload as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function getCurrentPublicProfile(): Promise<PublicProfile | null> {
  const userId = await getSessionUserId();
  if (!userId) {
    return null;
  }

  const pool = getDbPool();
  if (!pool) {
    return null;
  }

  try {
    const [rows] = await pool.query<ProfileRow[]>(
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
      [userId],
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      faculty: row.faculty,
      study_program: row.study_program,
      semester: toNullableNumber(row.semester),
      gpa_min: toNullableNumber(row.gpa_min),
      gpa_max: toNullableNumber(row.gpa_max),
      income_bracket: row.income_bracket,
      enrollment: row.enrollment,
      clash_window_days: Number(row.clash_window_days ?? 3),
      created_at:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : row.created_at,
      updated_at:
        row.updated_at instanceof Date
          ? row.updated_at.toISOString()
          : row.updated_at,
    };
  } catch {
    return null;
  }
}
