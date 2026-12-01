/**
 * parse-upload.ts
 * Reads an Excel file (.xlsx) and returns structured event + guest data,
 * or a list of human-readable validation errors.
 *
 * Sheet names accepted (case-insensitive, trimmed):
 *   "guests" and "event"
 *
 * Column names accepted (case-insensitive, trimmed, underscores/spaces interchangeable):
 *   Guests sheet: guest_id, name, email, vip
 *   Event sheet:  event_id, event_name, venue_capacity, host_email,
 *                 reminder_gap_minutes, rsvp_window_minutes
 */

import * as XLSX from "xlsx";
import { z } from "zod";

// ── Zod schemas ───────────────────────────────────────────────────────────────

// Accepts Yes/Y/TRUE/1 (case-insensitive) as true, everything else as false.
const vipSchema = z.preprocess((v) => {
  const s = String(v ?? "").trim().toLowerCase();
  return ["yes", "y", "true", "1"].includes(s);
}, z.boolean());

const emailSchema = z
  .string()
  .trim()
  .email("invalid email address");

const guestRowSchema = z.object({
  guest_id: z.string().trim().min(1, "guest_id is empty"),
  name: z.string().trim().min(1, "name is empty"),
  email: emailSchema,
  vip: vipSchema,
});

const eventRowSchema = z.object({
  event_id: z.string().trim().min(1, "event_id is empty"),
  event_name: z.string().trim().min(1, "event_name is empty"),
  venue_capacity: z.preprocess(
    (v) => Number(v),
    z.number().int().positive("venue_capacity must be a positive integer")
  ),
  host_email: emailSchema,
  reminder_gap_minutes: z.preprocess(
    (v) => Number(v),
    z.number().positive("reminder_gap_minutes must be positive")
  ),
  rsvp_window_minutes: z.preprocess(
    (v) => Number(v),
    z.number().positive("rsvp_window_minutes must be positive")
  ),
});

// ── Public types ──────────────────────────────────────────────────────────────

export type GuestRow = z.infer<typeof guestRowSchema>;
export type EventRow = z.infer<typeof eventRowSchema>;

export type ParseSuccess = {
  ok: true;
  event: EventRow;
  guests: GuestRow[];
};

export type ParseFailure = {
  ok: false;
  eventId: string | null; // best-effort; null if unreadable
  errors: string[];
};

export type ParseResult = ParseSuccess | ParseFailure;

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Normalise a column header: lowercase, trim, replace spaces with underscores */
function normaliseKey(k: string): string {
  return k.trim().toLowerCase().replace(/\s+/g, "_");
}

/**
 * Convert a SheetJS sheet to an array of plain objects, normalising keys.
 * Returns [] if the sheet is empty.
 */
function sheetToObjects(sheet: XLSX.WorkSheet): Record<string, unknown>[] {
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: true,
  });
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [normaliseKey(k), v])
    )
  );
}

/** Find a sheet by name case-insensitively */
function findSheet(
  wb: XLSX.WorkBook,
  name: string
): XLSX.WorkSheet | null {
  const match = wb.SheetNames.find(
    (n) => n.trim().toLowerCase() === name.toLowerCase()
  );
  return match ? wb.Sheets[match] : null;
}

// ── Main export ───────────────────────────────────────────────────────────────

export function parseUpload(buffer: Buffer): ParseResult {
  const errors: string[] = [];
  let eventId: string | null = null;

  // Parse workbook
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: "buffer" });
  } catch {
    return { ok: false, eventId: null, errors: ["File could not be read as a valid Excel (.xlsx) file."] };
  }

  // ── Event sheet ──────────────────────────────────────────────────────────
  const eventSheet = findSheet(wb, "event");
  if (!eventSheet) {
    errors.push('Missing sheet named "event". The file must contain an "event" sheet and a "guests" sheet.');
  }

  let event: EventRow | null = null;

  if (eventSheet) {
    const rows = sheetToObjects(eventSheet);
    if (rows.length === 0) {
      errors.push('The "event" sheet has no data rows.');
    } else {
      const result = eventRowSchema.safeParse(rows[0]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push(`Event sheet — ${issue.path.join(".")}: ${issue.message}`);
        }
      } else {
        event = result.data;
        eventId = event.event_id;
      }
    }
  }

  // ── Guests sheet ─────────────────────────────────────────────────────────
  const guestsSheet = findSheet(wb, "guests");
  if (!guestsSheet) {
    errors.push('Missing sheet named "guests". The file must contain a "guests" sheet.');
  }

  const guests: GuestRow[] = [];

  if (guestsSheet) {
    const rows = sheetToObjects(guestsSheet);
    if (rows.length === 0) {
      errors.push('The "guests" sheet has no data rows (guest list is empty).');
    } else {
      const seenIds = new Set<string>();

      rows.forEach((row, i) => {
        const rowNum = i + 2; // 1-indexed, +1 for header row
        const result = guestRowSchema.safeParse(row);

        if (!result.success) {
          for (const issue of result.error.issues) {
            const field = issue.path.join(".");
            const rawId = String(row["guest_id"] ?? "").trim() || `row ${rowNum}`;
            errors.push(`Guest ${rawId} — ${field}: ${issue.message}`);
          }
        } else {
          const g = result.data;
          if (seenIds.has(g.guest_id)) {
            errors.push(`Guest ${g.guest_id} — duplicate guest_id. Each guest must have a unique ID.`);
          } else {
            seenIds.add(g.guest_id);
            guests.push(g);
          }
        }
      });
    }
  }

  if (errors.length > 0) {
    return { ok: false, eventId, errors };
  }

  return { ok: true, event: event!, guests };
}
