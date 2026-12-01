import * as XLSX from "xlsx";
const wb = XLSX.utils.book_new();
const guests = [
  { guest_id: "G001", name: "Aadit Jain", email: "jainaadit883@gmail.com", vip: "Yes" },
  { guest_id: "G002", name: "Test Guest", email: "aadit_jain@pg27.mesaschool.co", vip: "No" },
];
const event = [{
  event_id: "EV-02",
  event_name: "Real Email Test",
  venue_capacity: 10,
  host_email: "jainaadit883@gmail.com",
  reminder_gap_minutes: 2,
  rsvp_window_minutes: 5,
}];
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(guests), "guests");
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(event), "event");
XLSX.writeFile(wb, "/Users/aadit/Desktop/test-real-emails.xlsx");
console.log("Created test-real-emails.xlsx on Desktop");
