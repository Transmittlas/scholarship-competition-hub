import { NextRequest, NextResponse } from "next/server";
import { POST as loginPost } from "../login/route";

export async function POST(request: NextRequest) {
    const res = await loginPost(request);
    if (!res.ok) {
        return res;
    }

    const data = await res.json().catch(() => ({}));
    const role =
    data?.user?.role === "contributor" ? "contributor" : "student";

    const adapted = NextResponse.json(
        { status: "authenticated", role },
        { status: 200 }
    );

    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
        adapted.headers.set("set-cookie", setCookie);
    }

    return adapted;
}
