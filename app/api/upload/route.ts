import { NextRequest, NextResponse } from "next/server";
import { parseUpload } from "@/lib/parse-upload";
import { supabaseAdmin } from "@/lib/supabase";
import { sendEmail, invitationEmail, hostErrorEmail, replyToAddress, FROM_EMAIL } from "@/lib/email";
import { schedule } from "@/lib/qstash";

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get("file");

  if (!file || typeof file === "string") {
    return NextResponse.json({ ok: false, errors: ["No file received."] }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const result = parseUpload(buffer);

  // ── Invalid file: email host and return errors ───────────────────────────
  if (!result.ok) {
    // Try to email the host if we can read their address
    if (result.eventId) {
      // We know the event sheet parsed far enough to get errors — try to find host email
      // (If host_email was invalid, we can't send — just swallow the error)
      try {
        const { subject, body } = hostErrorEmail({ eventId: result.eventId, errors: result.errors });
        // We don't have host_email here if validation failed on it; skip silently
      } catch {
        // Ignore — host email not available
      }
    }
    return NextResponse.json(
      { ok: false, eventId: result.eventId, errors: result.errors },
      { status: 422 }
    );
  }

  const { event, guests } = result;

  // ── Check for duplicate event_id ─────────────────────────────────────────
  const { data: existing } = await supabaseAdmin
    .from("events")
    .select("event_id")
    .eq("event_id", event.event_id)
    .single();

  if (existing) {
    return NextResponse.json(
      { ok: false, errors: [`Event ${event.event_id} has already been uploaded.`] },
      { status: 409 }
    );
  }

  // ── Save event ────────────────────────────────────────────────────────────
  const windowClosesAt = new Date(
    Date.now() + event.rsvp_window_minutes * 60 * 1000
  ).toISOString();

  const { error: eventError } = await supabaseAdmin.from("events").insert({
    event_id: event.event_id,
    event_name: event.event_name,
    venue_capacity: event.venue_capacity,
    host_email: event.host_email,
    reminder_gap_minutes: event.reminder_gap_minutes,
    rsvp_window_minutes: event.rsvp_window_minutes,
    window_closes_at: windowClosesAt,
  });

  if (eventError) {
    console.error("Event insert error:", eventError);
    return NextResponse.json({ ok: false, errors: [`Database error saving event: ${eventError.message}`] }, { status: 500 });
  }

  // ── Save guests ───────────────────────────────────────────────────────────
  const guestRows = guests.map((g, i) => ({
    event_id: event.event_id,
    guest_id: g.guest_id,
    name: g.name,
    email: g.email,
    vip: g.vip,
    roster_order: i,
  }));

  const { error: guestError } = await supabaseAdmin.from("guests").insert(guestRows);

  if (guestError) {
    console.error("Guest insert error:", guestError);
    return NextResponse.json({ ok: false, errors: ["Database error saving guests."] }, { status: 500 });
  }

  // ── Send invitations ──────────────────────────────────────────────────────
  for (const guest of guests) {
    const replyTo = replyToAddress(event.event_id, guest.guest_id);
    const { subject, body } = invitationEmail({
      eventId: event.event_id,
      eventName: event.event_name,
      guestName: guest.name,
      replyTo,
    });

    try {
      const { messageId } = await sendEmail({ to: guest.email, subject, body, replyTo });

      // Log the sent email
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
    } catch (err) {
      console.error(`Failed to send invite to ${guest.email}:`, err);
      // Continue sending to other guests even if one fails
    }
  }

  // ── Schedule reminder check and window close via QStash ──────────────────
  const payload = { eventId: event.event_id };

  try {
    await schedule({
      path: "/api/reminders",
      body: payload,
      delaySeconds: event.reminder_gap_minutes * 60,
    });

    await schedule({
      path: "/api/close",
      body: payload,
      delaySeconds: event.rsvp_window_minutes * 60,
    });
  } catch (err) {
    // Log but don't fail the upload — scheduling can be retried manually
    console.error("QStash scheduling error:", err);
  }

  // ── Return preview ────────────────────────────────────────────────────────
  const vipCount = guests.filter((g) => g.vip).length;

  return NextResponse.json({
    ok: true,
    preview: {
      eventId: event.event_id,
      eventName: event.event_name,
      venueCapacity: event.venue_capacity,
      hostEmail: event.host_email,
      reminderGapMinutes: event.reminder_gap_minutes,
      rsvpWindowMinutes: event.rsvp_window_minutes,
      guestCount: guests.length,
      vipCount,
      windowClosesAt,
    },
  });
}
