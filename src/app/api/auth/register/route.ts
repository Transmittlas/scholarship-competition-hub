import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import {
  hashPassword,
  setSessionCookie,
  signSessionToken,
  toPublicProfile,
} from "@/lib/auth";
import { pool } from "@/lib/db";
import type { UserRole } from "@/types/database";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ExistingUserRow extends RowDataPacket {
  id: string;
}

interface InsertedProfileRow extends RowDataPacket {
  id: string;
  email: string;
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

  const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const rawFullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword =
    typeof body.confirm_password === "string" ? body.confirm_password : undefined;
  const rawRole = body.role === undefined ? "student" : body.role;

  if (!rawFullName) {
    return NextResponse.json(
      { error: "Full name is required." },
      { status: 400 }
    );
  }

  if (rawFullName.length > 150) {
    return NextResponse.json(
      { error: "Full name must be 150 characters or fewer." },
      { status: 400 }
    );
  }

  if (!rawEmail || !EMAIL_REGEX.test(rawEmail) || rawEmail.length > 255) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters long." },
      { status: 400 }
    );
  }

  if (password.length > 128) {
    return NextResponse.json(
      { error: "Password must be 128 characters or fewer." },
      { status: 400 }
    );
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    return NextResponse.json(
      { error: "Passwords do not match." },
      { status: 400 }
    );
  }

  if (rawRole !== "student" && rawRole !== "contributor") {
    return NextResponse.json(
      { error: "Role must be either student or contributor." },
      { status: 400 }
    );
  }

  try {
    const [existing] = await pool.query<ExistingUserRow[]>(
      "SELECT id FROM profiles WHERE email = ? LIMIT 1",
      [rawEmail]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = randomUUID();
    const passwordHash = await hashPassword(password);

    await pool.execute(
      `INSERT INTO profiles (id, email, password_hash, full_name, role, enrollment)
       VALUES (?, ?, ?, ?, ?, 'active')`,
      [userId, rawEmail, passwordHash, rawFullName, rawRole]
    );

    const [rows] = await pool.query<InsertedProfileRow[]>(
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
      return NextResponse.json(
        { error: "Failed to load created user profile." },
        { status: 500 }
      );
    }

    const insertedRow = rows[0];
    if (!insertedRow) {
      return NextResponse.json(
        { error: 'Failed to load newly created profile' },
        { status: 500 }
      );
    }

    const user = toPublicProfile(insertedRow);
    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    await setSessionCookie(token);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "ER_DUP_ENTRY"
    ) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    console.error("Register error:", error);
    return NextResponse.json(
      { error: "Unable to create account right now. Please try again." },
      { status: 500 }
    );
  }
}
