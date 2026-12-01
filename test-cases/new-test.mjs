import * as XLSX from "xlsx";

const eventId = "EV-" + Date.now();
const wb = XLSX.utils.book_new();

XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
  { guest_id: "G001", name: "Aadit Jain",   email: "jainaadit883@gmail.com",        vip: "Yes" },
  { guest_id: "G002", name: "Test Guest",   email: "aadit_jain@pg27.mesaschool.co", vip: "No"  },
]), "guests");

XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{
  event_id:              eventId,
  event_name:            "Basil & Brass Test",
  venue_capacity:        10,
  host_email:            "jainaadit883@gmail.com",
  reminder_gap_minutes:  2,
  rsvp_window_minutes:   5,
}]), "event");

const out = `/Users/aadit/Desktop/test-${eventId}.xlsx`;
XLSX.writeFile(wb, out);
console.log(`Created: ${out}`);
