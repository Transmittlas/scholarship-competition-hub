import bcrypt from "bcryptjs";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import type { RowDataPacket } from "mysql2/promise";
import { pool } from "@/lib/db";
import type { PublicProfile, UserRole } from "@/types/database";

export const SESSION_COOKIE_NAME = "match_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
}

interface ProfileRow extends RowDataPacket {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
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

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "AUTH_SECRET environment variable is missing or too short. Check your .env.local file."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function signSessionToken(
  payload: SessionPayload
): Promise<string> {
  return new SignJWT({
    email: payload.email,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      (payload.role !== "student" && payload.role !== "contributor")
    ) {
      return null;
    }

    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

export function toPublicProfile(row: ProfileRow): PublicProfile {
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    faculty: row.faculty ?? null,
    study_program: row.study_program ?? null,
    semester:
      row.semester !== null && row.semester !== undefined
        ? Number(row.semester)
        : null,
    gpa_min:
      row.gpa_min !== null && row.gpa_min !== undefined
        ? Number(row.gpa_min)
        : null,
    gpa_max:
      row.gpa_max !== null && row.gpa_max !== undefined
        ? Number(row.gpa_max)
        : null,
    income_bracket: row.income_bracket ?? null,
    enrollment: row.enrollment ?? null,
    clash_window_days: Number(row.clash_window_days ?? 3),
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
    updated_at:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at),
  };
}

export async function getCurrentUser(): Promise<PublicProfile | null> {
  const session = await getSession();
  if (!session) {
    return null;
  }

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
    [session.userId]
  );

  if (rows.length === 0) {
    return null;
  }

  const profileRow = rows[0];
  if (!profileRow) {
    throw new Error('Profile not found after creation');
  }
  return toPublicProfile(profileRow);
}
