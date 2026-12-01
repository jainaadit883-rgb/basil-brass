import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;
import { supabaseAdmin } from "@/lib/supabase";
import { analyzeReply } from "@/lib/gemini";
import {
  sendEmail,
  clarificationEmail,
  FROM_EMAIL,
} from "@/lib/email";

// Postmark inbound webhook payload (fields we use)
interface PostmarkInbound {
  From: string;
  MailboxHash: string;      // "{eventId}-{guestId}" lowercased
  TextBody: string;
  StrippedTextReply?: string;
  Subject: string;
  MessageID: string;
}

export async function POST(req: NextRequest) {
  let payload: PostmarkInbound;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const hash = (payload.MailboxHash ?? "").toLowerCase().trim();
  if (!hash) {
    return NextResponse.json({ ok: false, error: "No MailboxHash" }, { status: 400 });
  }

  // ── Find guest by hash ───────────────────────────────────────────────────────
  const { data: rows, error: lookupError } = await supabaseAdmin
    .from("guests")
    .select("*, events(*)")
    .filter("event_id", "neq", "")  // force join hint — actual filter below
    .limit(1000);

  if (lookupError || !rows) {
    console.error("Guest lookup error:", lookupError);
    return NextResponse.json({ ok: false, error: "DB error" }, { status: 500 });
  }

  // Find the guest whose computed hash matches
  const guest = rows.find(
    (g: any) => `${g.event_id}-${g.guest_id}`.toLowerCase() === hash
  );

  if (!guest) {
    console.warn("No guest found for hash:", hash);
    return NextResponse.json({ ok: false, error: "Guest not found" }, { status: 404 });
  }

  // ── Load event ───────────────────────────────────────────────────────────────
  const { data: event } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("event_id", guest.event_id)
    .single();

  if (!event) {
    return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });
  }

  // ── Ignore if opted out ──────────────────────────────────────────────────────
  if (guest.opted_out) {
    return NextResponse.json({ ok: true, note: "opted_out — ignored" });
  }

  // Log the inbound email
  await supabaseAdmin.from("email_log").insert({
    event_id: guest.event_id,
    guest_id: guest.guest_id,
    direction: "inbound",
    message_id: payload.MessageID,
    subject: payload.Subject,
    to_email: FROM_EMAIL,
    from_email: payload.From,
    body: payload.StrippedTextReply ?? payload.TextBody,
  }).then(() => {});   // best-effort

  // ── Analyse reply with Gemini ────────────────────────────────────────────────
  const replyText = (payload.StrippedTextReply ?? payload.TextBody ?? "").trim();
  let analysis;
  try {
    analysis = await analyzeReply(replyText);
  } catch (err) {
    console.error("Gemini error:", err);
    return NextResponse.json({ ok: false, error: "AI analysis failed" }, { status: 500 });
  }

  const { intent, plusOnes, dietary } = analysis;

  // ── Apply business rules ─────────────────────────────────────────────────────

  if (intent === "opt_out") {
    await supabaseAdmin
      .from("guests")
      .update({ opted_out: true, status: "declined" })
      .eq("id", guest.id);
    return NextResponse.json({ ok: true, action: "opted_out" });
  }

  if (intent === "declining") {
    await supabaseAdmin
      .from("guests")
      .update({ status: "declined" })
      .eq("id", guest.id);
    return NextResponse.json({ ok: true, action: "declined" });
  }

  if (intent === "attending") {
    await supabaseAdmin
      .from("guests")
      .update({
        status: "attending",
        plus_ones: plusOnes,
        dietary,
        awaiting_clarification: false,
        clear_attending_at: new Date().toISOString(),
      })
      .eq("id", guest.id);
    return NextResponse.json({ ok: true, action: "attending", plusOnes, dietary });
  }

  // intent === "unclear"
  if (!guest.awaiting_clarification) {
    // First unclear reply → send clarification email
    const { subject, body } = clarificationEmail({
      eventId: event.event_id,
      eventName: event.event_name,
      guestName: guest.name,
    });

    try {
      const { messageId } = await sendEmail({ to: guest.email, subject, body });
      await supabaseAdmin.from("email_log").insert({
        event_id: guest.event_id,
        guest_id: guest.guest_id,
        direction: "outbound",
        message_id: messageId,
        subject,
        to_email: guest.email,
        from_email: FROM_EMAIL,
        body,
      });
    } catch (err) {
      console.error("Failed to send clarification:", err);
    }

    await supabaseAdmin
      .from("guests")
      .update({ awaiting_clarification: true })
      .eq("id", guest.id);

    return NextResponse.json({ ok: true, action: "clarification_sent" });
  }

  // Second unclear reply → mark as not attending
  await supabaseAdmin
    .from("guests")
    .update({ status: "declined", awaiting_clarification: false })
    .eq("id", guest.id);

  return NextResponse.json({ ok: true, action: "declined_after_two_unclear" });
}
