import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { allocateSeats } from "@/lib/seating";
import {
  sendEmail,
  waitlistEmail,
  escalationEmail,
  finalHeadcountEmail,
  FROM_EMAIL,
} from "@/lib/email";

export async function POST(req: NextRequest) {
  const { eventId } = await req.json();
  if (!eventId) return NextResponse.json({ ok: false, error: "Missing eventId" }, { status: 400 });

  // Load event
  const { data: event } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("event_id", eventId)
    .single();

  if (!event) return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });
  if (event.closed) return NextResponse.json({ ok: true, note: "Already closed" });

  // Mark event closed
  await supabaseAdmin.from("events").update({ closed: true }).eq("event_id", eventId);

  // Load all guests
  const { data: allGuests } = await supabaseAdmin
    .from("guests")
    .select("*")
    .eq("event_id", eventId);

  if (!allGuests) return NextResponse.json({ ok: false, error: "Could not load guests" }, { status: 500 });

  // ── Handle non-responders ────────────────────────────────────────────────────

  const noResponse = allGuests.filter(
    (g) => g.status === null && !g.opted_out
  );

  for (const guest of noResponse) {
    if (guest.vip) {
      // VIP no-show → escalation email to host
      const { subject, body } = escalationEmail({
        eventId: event.event_id,
        eventName: event.event_name,
        guestId: guest.guest_id,
        guestName: guest.name,
        guestEmail: guest.email,
      });
      try {
        const { messageId } = await sendEmail({ to: event.host_email, subject, body });
        await supabaseAdmin.from("email_log").insert({
          event_id: event.event_id,
          guest_id: guest.guest_id,
          direction: "outbound",
          message_id: messageId,
          subject,
          to_email: event.host_email,
          from_email: FROM_EMAIL,
          body,
        });
      } catch (err) {
        console.error("Escalation email failed:", err);
      }
    }

    // Mark no-show as declined
    await supabaseAdmin
      .from("guests")
      .update({ status: "declined" })
      .eq("id", guest.id);
  }

  // ── Seat allocation ──────────────────────────────────────────────────────────

  const attending = allGuests.filter((g) => g.status === "attending");

  const { seated, waitlisted } = allocateSeats(
    attending.map((g) => ({
      id: g.id,
      guest_id: g.guest_id,
      name: g.name,
      email: g.email,
      vip: g.vip,
      roster_order: g.roster_order,
      plus_ones: g.plus_ones ?? 0,
      dietary: g.dietary ?? [],
    })),
    event.venue_capacity
  );

  // Update seated guests
  for (const g of seated) {
    await supabaseAdmin.from("guests").update({ status: "seated" }).eq("id", g.id);
  }

  // Update waitlisted guests + send waitlist emails
  for (const g of waitlisted) {
    await supabaseAdmin.from("guests").update({ status: "waitlisted" }).eq("id", g.id);

    const { subject, body } = waitlistEmail({
      eventId: event.event_id,
      eventName: event.event_name,
      guestName: g.name,
    });

    try {
      const { messageId } = await sendEmail({ to: g.email, subject, body });
      await supabaseAdmin.from("email_log").insert({
        event_id: event.event_id,
        guest_id: g.guest_id,
        direction: "outbound",
        message_id: messageId,
        subject,
        to_email: g.email,
        from_email: FROM_EMAIL,
        body,
      });
    } catch (err) {
      console.error("Waitlist email failed:", err);
    }
  }

  // ── Final headcount report ───────────────────────────────────────────────────

  const totalSeated = seated.reduce((sum, g) => sum + 1 + g.plus_ones, 0);

  const dietary: Record<string, number> = {};
  for (const g of seated) {
    for (const req of g.dietary) {
      const key = req.toLowerCase().trim();
      dietary[key] = (dietary[key] ?? 0) + 1;
    }
  }

  const lines = seated.map((g) => {
    const plusStr = g.plus_ones > 0 ? ` + ${g.plus_ones} guest(s)` : "";
    const dietStr = g.dietary.length > 0 ? ` [${g.dietary.join(", ")}]` : "";
    const vipStr = g.vip ? " ★" : "";
    return `  ${g.name}${vipStr}${plusStr}${dietStr}`;
  });

  const { subject, body } = finalHeadcountEmail({
    eventId: event.event_id,
    eventName: event.event_name,
    lines,
    totalSeated,
    dietary,
  });

  try {
    const { messageId } = await sendEmail({ to: event.host_email, subject, body });
    await supabaseAdmin.from("email_log").insert({
      event_id: event.event_id,
      guest_id: "HOST",
      direction: "outbound",
      message_id: messageId,
      subject,
      to_email: event.host_email,
      from_email: FROM_EMAIL,
      body,
    });
  } catch (err) {
    console.error("Final headcount email failed:", err);
  }

  return NextResponse.json({
    ok: true,
    seated: seated.length,
    waitlisted: waitlisted.length,
    totalSeated,
  });
}
