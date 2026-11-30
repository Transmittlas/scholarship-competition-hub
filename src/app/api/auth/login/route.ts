import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import {
  setSessionCookie,
  signSessionToken,
  toPublicProfile,
  verifyPassword,
} from "@/lib/auth";
import { pool } from "@/lib/db";
import type { UserRole } from "@/types/database";

interface LoginProfileRow extends RowDataPacket {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  faculty: string | null;
  study_program: string | null;
  semester: number | string | null;
  gpa_min: number | string | null;
  gpa_max: number | string | null;
  income_bracket: "low" | "middle_low" | "middle" | "high" | null;
  enrollment: "active" | "leave" | "graduated" | null;
  clash_window_days: number | string;
  created_at: Date | string;
  updated_at: Date | string;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  try {
    const [rows] = await pool.query<LoginProfileRow[]>(
      `SELECT
        id,
        email,
        password_hash,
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
      WHERE email = ?
      LIMIT 1`,
      [email]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const row = rows[0];
    if (!row) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }
    const isValid = await verifyPassword(password, row.password_hash);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const user = toPublicProfile(row);
    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    await setSessionCookie(token);

    return NextResponse.json({ user }, { status: 200 });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
