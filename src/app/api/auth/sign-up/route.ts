import { NextRequest, NextResponse } from "next/server";
import { POST as registerPost } from "../register/route";

export async function POST(request: NextRequest) {
    const body = await request.json();

    const emailPrefix =
    typeof body.email === "string" && body.email.includes("@")
    ? body.email.split("@")[0]
    : "Student";

    const normalizedBody = {
        ...body,
        full_name: body.full_name ?? body.fullName ?? body.name ?? emailPrefix,
    };

    const forwardedRequest = new NextRequest(request.url, {
        method: "POST",
        headers: request.headers,
        body: JSON.stringify(normalizedBody),
    });

    const res = await registerPost(forwardedRequest);
    if (!res.ok) {
        return res;
    }

    return NextResponse.json(
        { status: "verification_required" },
        { status: 201 }
    );
}
