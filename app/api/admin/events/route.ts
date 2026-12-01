import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const { data: events } = await supabaseAdmin
    .from("events")
    .select("*")
    .order("created_at", { ascending: false });

  const { data: guests } = await supabaseAdmin
    .from("guests")
    .select("*")
    .order("roster_order", { ascending: true });

  return NextResponse.json({ ok: true, events: events ?? [], guests: guests ?? [] });
}
