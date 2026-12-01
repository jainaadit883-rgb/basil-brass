import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { sendEmail, reminderEmail, FROM_EMAIL } from "@/lib/email";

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
  if (event.closed) return NextResponse.json({ ok: true, note: "Event already closed" });

  // Find guests who haven't responded and haven't been reminded yet
  const { data: guests } = await supabaseAdmin
    .from("guests")
    .select("*")
    .eq("event_id", eventId)
    .is("status", null)
    .eq("opted_out", false)
    .eq("awaiting_clarification", false)
    .lt("reminder_count", 1);

  if (!guests || guests.length === 0) {
    return NextResponse.json({ ok: true, reminded: 0 });
  }

  let reminded = 0;

  for (const guest of guests) {
    const { subject, body } = reminderEmail({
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

      await supabaseAdmin
        .from("guests")
        .update({ reminder_count: (guest.reminder_count ?? 0) + 1 })
        .eq("id", guest.id);

      reminded++;
    } catch (err) {
      console.error(`Reminder failed for ${guest.email}:`, err);
    }
  }

  return NextResponse.json({ ok: true, reminded });
}
