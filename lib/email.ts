import { Resend } from "resend";

// Lazy-initialize so the client is created at request time, not build time
function getResend() {
  return new Resend(process.env.RESEND_API_KEY!);
}

export const FROM_EMAIL = "onboarding@resend.dev";
export const INBOUND_ADDRESS = process.env.POSTMARK_INBOUND_ADDRESS!;

export function replyToAddress(eventId: string, guestId: string): string {
  const [local, domain] = INBOUND_ADDRESS.split("@");
  const hash = `${eventId}-${guestId}`.toLowerCase().replace(/\s+/g, "-");
  return `${local}+${hash}@${domain}`;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  body: string;
  replyTo?: string;
}

export interface SendEmailResult {
  messageId: string;
}

export async function sendEmail(params: SendEmailParams): Promise<SendEmailResult> {
  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: params.to,
    subject: params.subject,
    text: params.body,
    replyTo: params.replyTo,
  });

  if (error || !data) {
    throw new Error(`Resend error: ${error?.message ?? "unknown"}`);
  }

  return { messageId: data.id };
}

// ── Email templates ───────────────────────────────────────────────────────────

export function invitationEmail(opts: {
  eventId: string;
  eventName: string;
  guestName: string;
  replyTo: string;
}): { subject: string; body: string } {
  return {
    subject: `[${opts.eventId}] You're invited to ${opts.eventName}`,
    body: `Hi ${opts.guestName},

You're invited to ${opts.eventName}.

Please reply to this email and let us know:
1. Are you coming?
2. Are you bringing anyone with you? If so, how many people?
3. Do you have any dietary requirements?

Just reply in your own words — we'll take care of the rest.

Best regards,
Basil & Brass Events`,
  };
}

export function clarificationEmail(opts: {
  eventId: string;
  eventName: string;
  guestName: string;
}): { subject: string; body: string } {
  return {
    subject: `[${opts.eventId}] Quick clarification — ${opts.eventName}`,
    body: `Hi ${opts.guestName},

Thanks for your reply! We just need a quick clarification — will you be attending ${opts.eventName}?

A simple "yes" or "no" works perfectly.

Best regards,
Basil & Brass Events`,
  };
}

export function reminderEmail(opts: {
  eventId: string;
  eventName: string;
  guestName: string;
}): { subject: string; body: string } {
  return {
    subject: `[${opts.eventId}] Reminder — ${opts.eventName} RSVP`,
    body: `Hi ${opts.guestName},

Just a quick reminder — we haven't heard from you yet about ${opts.eventName}.

Please reply to this email with:
1. Are you coming?
2. Are you bringing anyone?
3. Any dietary requirements?

Best regards,
Basil & Brass Events`,
  };
}

export function waitlistEmail(opts: {
  eventId: string;
  eventName: string;
  guestName: string;
}): { subject: string; body: string } {
  return {
    subject: `[${opts.eventId}] Waitlist — ${opts.eventName}`,
    body: `Hi ${opts.guestName},

Thank you for your interest in ${opts.eventName}. Unfortunately, the venue is now at full capacity and you have been placed on the waitlist.

We will contact you if a spot becomes available.

Best regards,
Basil & Brass Events`,
  };
}

export function escalationEmail(opts: {
  eventId: string;
  eventName: string;
  guestId: string;
  guestName: string;
  guestEmail: string;
}): { subject: string; body: string } {
  return {
    subject: `[${opts.eventId}] ESCALATION [${opts.guestId}]`,
    body: `This is an automated alert.

VIP guest ${opts.guestName} (${opts.guestId}, ${opts.guestEmail}) has not replied to the RSVP for ${opts.eventName} and the window has now closed.

They have NOT been counted in the headcount. Please follow up directly.

— Basil & Brass RSVP System`,
  };
}

export function hostErrorEmail(opts: {
  eventId: string | null;
  errors: string[];
}): { subject: string; body: string } {
  const id = opts.eventId ?? "INVALID-UPLOAD";
  return {
    subject: `[${id}] Upload failed — please fix and re-upload`,
    body: `Your guest list upload could not be processed due to the following error(s):

${opts.errors.map((e, i) => `${i + 1}. ${e}`).join("\n")}

Please fix the file and upload it again.

— Basil & Brass RSVP System`,
  };
}

export function finalHeadcountEmail(opts: {
  eventId: string;
  eventName: string;
  lines: string[];
  totalSeated: number;
  dietary: Record<string, number>;
}): { subject: string; body: string } {
  const dietaryLines =
    Object.entries(opts.dietary).length > 0
      ? Object.entries(opts.dietary)
          .map(([req, count]) => `  ${req}: ${count}`)
          .join("\n")
      : "  None reported";

  return {
    subject: `[${opts.eventId}] Final headcount`,
    body: `Final headcount for ${opts.eventName}:

${opts.lines.join("\n")}

Total seated (including plus-ones): ${opts.totalSeated}

Dietary requirements among seated guests:
${dietaryLines}

— Basil & Brass RSVP System`,
  };
}
