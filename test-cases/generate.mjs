/**
 * Generates all test-case Excel files.
 * Run from project root: node test-cases/generate.mjs
 */
import * as XLSX from "xlsx";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function wb(guestRows, eventRow) {
  const book = XLSX.utils.book_new();
  const gSheet = XLSX.utils.json_to_sheet(guestRows);
  const eSheet = XLSX.utils.json_to_sheet(eventRow ? [eventRow] : []);
  XLSX.utils.book_append_sheet(book, gSheet, "guests");
  XLSX.utils.book_append_sheet(book, eSheet, "event");
  return book;
}

function wbNoGuests(eventRow) {
  const book = XLSX.utils.book_new();
  const eSheet = XLSX.utils.json_to_sheet([eventRow]);
  XLSX.utils.book_append_sheet(book, eSheet, "event");
  return book;
}

function wbNoEvent(guestRows) {
  const book = XLSX.utils.book_new();
  const gSheet = XLSX.utils.json_to_sheet(guestRows);
  XLSX.utils.book_append_sheet(book, gSheet, "guests");
  return book;
}

const validEvent = {
  event_id: "EV-01",
  event_name: "Annual Client Dinner",
  venue_capacity: 60,
  host_email: "host@example.com",
  reminder_gap_minutes: 15,
  rsvp_window_minutes: 45,
};

const validGuests = [
  { guest_id: "G001", name: "Neha Joshi",    email: "neha@example.com",    vip: "Yes" },
  { guest_id: "G002", name: "Rahul Mehta",   email: "rahul@example.com",   vip: "No"  },
  { guest_id: "G003", name: "Priya Sharma",  email: "priya@example.com",   vip: "Y"   },
  { guest_id: "G004", name: "Amit Desai",    email: "amit@example.com",    vip: "1"   },
  { guest_id: "G005", name: "Sunita Kapoor", email: "sunita@example.com",  vip: "TRUE"},
];

const cases = [
  {
    name: "valid",
    book: wb(validGuests, validEvent),
    desc: "Valid file — should show preview with 5 guests, 3 VIPs, capacity 60.",
  },
  {
    name: "invalid-missing-guests-sheet",
    book: wbNoGuests(validEvent),
    desc: 'Missing "guests" sheet — error: Missing sheet named "guests".',
  },
  {
    name: "invalid-missing-event-sheet",
    book: wbNoEvent(validGuests),
    desc: 'Missing "event" sheet — error: Missing sheet named "event".',
  },
  {
    name: "invalid-empty-guest-list",
    book: wb([], validEvent),
    desc: 'guests sheet exists but has zero data rows — error: guest list is empty.',
  },
  {
    name: "invalid-guest-missing-email",
    book: wb(
      [
        ...validGuests.slice(0, 2),
        { guest_id: "G003", name: "No Email", email: "", vip: "No" },
      ],
      validEvent
    ),
    desc: "Guest G003 has no email address — error on that specific guest.",
  },
  {
    name: "invalid-guest-bad-email",
    book: wb(
      [
        ...validGuests.slice(0, 2),
        { guest_id: "G003", name: "Bad Email", email: "not-an-email", vip: "No" },
      ],
      validEvent
    ),
    desc: "Guest G003 has a malformed email — validation error.",
  },
  {
    name: "invalid-duplicate-guest-id",
    book: wb(
      [
        { guest_id: "G001", name: "Neha Joshi",  email: "neha@example.com",  vip: "Yes" },
        { guest_id: "G001", name: "Duplicate",   email: "dup@example.com",   vip: "No"  },
      ],
      validEvent
    ),
    desc: "Guest G001 appears twice — error: duplicate guest_id.",
  },
  {
    name: "invalid-missing-host-email",
    book: wb(validGuests, { ...validEvent, host_email: "" }),
    desc: "host_email is blank — error on event sheet.",
  },
  {
    name: "invalid-zero-capacity",
    book: wb(validGuests, { ...validEvent, venue_capacity: 0 }),
    desc: "venue_capacity is 0 — error: must be a positive integer.",
  },
  {
    name: "invalid-negative-timing",
    book: wb(validGuests, { ...validEvent, reminder_gap_minutes: -5 }),
    desc: "reminder_gap_minutes is negative — error: must be positive.",
  },
  {
    name: "invalid-missing-guest-id",
    book: wb(
      [
        { guest_id: "", name: "No ID", email: "noid@example.com", vip: "No" },
      ],
      validEvent
    ),
    desc: "Guest has empty guest_id — error: guest_id is empty.",
  },
];

for (const c of cases) {
  const outPath = path.join(__dirname, `${c.name}.xlsx`);
  XLSX.writeFile(c.book, outPath);
  console.log(`✓ ${c.name}.xlsx`);
}

console.log("\nAll test cases generated.");
