import { NextResponse } from "next/server";
import { getCurrentUser, getSession } from "@/lib/auth";
import { updateProfileById, validateProfileUpdate } from "@/lib/profile";

export async function GET() {
  try {
    const profile = await getCurrentUser();
    if (!profile) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    return NextResponse.json({ profile }, { status: 200 });
  } catch (error) {
    console.error("GET /api/profile error:", error);
    return NextResponse.json(
      { error: "Unable to load profile." },
      { status: 500 }
    );
  }
}

async function handleUpdate(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const validation = validateProfileUpdate(body);
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error, fieldErrors: validation.fieldErrors },
      { status: 400 }
    );
  }

  try {
    const updated = await updateProfileById(session.userId, validation.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Profile not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ profile: updated }, { status: 200 });
  } catch (error) {
    console.error("Update /api/profile error:", error);
    return NextResponse.json(
      { error: "Unable to update profile." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  return handleUpdate(request);
}

export async function PUT(request: Request) {
  return handleUpdate(request);
}
