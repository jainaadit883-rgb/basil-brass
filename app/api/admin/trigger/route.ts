import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const { eventId, action } = await req.json();
  if (!eventId || !action) {
    return NextResponse.json({ ok: false, error: "Missing fields" }, { status: 400 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL!;
  const path = action === "reminders" ? "/api/reminders" : "/api/close";

  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventId }),
  });

  const data = await res.json();
  return NextResponse.json({ ok: res.ok, ...data });
}
