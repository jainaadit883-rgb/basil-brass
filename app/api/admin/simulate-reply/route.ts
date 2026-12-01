import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { analyzeReply } from "@/lib/gemini";
import { sendEmail, clarificationEmail, FROM_EMAIL } from "@/lib/email";

function checkSecret(req: NextRequest) {
  return req.headers.get("x-admin-secret") === process.env.ADMIN_SECRET;
}

export async function POST(req: NextRequest) {
  if (!checkSecret(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const { eventId, guestId, replyText } = await req.json();
  if (!eventId || !guestId || !replyText) {
    return NextResponse.json({ ok: false, error: "Missing fields" }, { status: 400 });
  }

  const { data: guest } = await supabaseAdmin
    .from("guests")
    .select("*")
    .eq("event_id", eventId)
    .eq("guest_id", guestId)
    .single();

  if (!guest) return NextResponse.json({ ok: false, error: "Guest not found" }, { status: 404 });

  const { data: event } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("event_id", eventId)
    .single();

  if (!event) return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });

  // Run Gemini analysis
  const analysis = await analyzeReply(replyText);
  const { intent, plusOnes, dietary } = analysis;

  if (intent === "opt_out") {
    await supabaseAdmin.from("guests").update({ opted_out: true, status: "declined" }).eq("id", guest.id);
    return NextResponse.json({ ok: true, action: "opted_out", analysis });
  }

  if (intent === "declining") {
    await supabaseAdmin.from("guests").update({ status: "declined" }).eq("id", guest.id);
    return NextResponse.json({ ok: true, action: "declined", analysis });
  }

  if (intent === "attending") {
    await supabaseAdmin.from("guests").update({
      status: "attending",
      plus_ones: plusOnes,
      dietary,
      awaiting_clarification: false,
      clear_attending_at: new Date().toISOString(),
    }).eq("id", guest.id);
    return NextResponse.json({ ok: true, action: "attending", analysis });
  }

  // unclear
  if (!guest.awaiting_clarification) {
    const { subject, body } = clarificationEmail({
      eventId: event.event_id,
      eventName: event.event_name,
      guestName: guest.name,
    });
    try {
      const { messageId } = await sendEmail({ to: guest.email, subject, body });
      await supabaseAdmin.from("email_log").insert({
        event_id: event.event_id,
        guest_id: guest.guest_id,
        direction: "outbound",
        message_id: messageId,
        subject,
        to_email: guest.email,
        from_email: FROM_EMAIL,
        body,
      });
    } catch {}
    await supabaseAdmin.from("guests").update({ awaiting_clarification: true }).eq("id", guest.id);
    return NextResponse.json({ ok: true, action: "clarification_sent", analysis });
  }

  await supabaseAdmin.from("guests").update({ status: "declined", awaiting_clarification: false }).eq("id", guest.id);
  return NextResponse.json({ ok: true, action: "declined_after_two_unclear", analysis });
}
