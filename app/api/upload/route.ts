import { NextRequest, NextResponse } from "next/server";
import { parseUpload } from "@/lib/parse-upload";

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get("file");

  if (!file || typeof file === "string") {
    return NextResponse.json(
      { ok: false, errors: ["No file received."] },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const result = parseUpload(buffer);

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, eventId: result.eventId, errors: result.errors },
      { status: 422 }
    );
  }

  const { event, guests } = result;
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
    },
  });
}
