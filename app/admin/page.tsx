"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

type Guest = {
  id: number;
  guest_id: string;
  name: string;
  email: string;
  vip: boolean;
  status: string | null;
  plus_ones: number;
  dietary: string[];
  awaiting_clarification: boolean;
  opted_out: boolean;
  reminder_count: number;
  roster_order: number;
};

type Event = {
  event_id: string;
  event_name: string;
  venue_capacity: number;
  host_email: string;
  reminder_gap_minutes: number;
  rsvp_window_minutes: number;
  closed: boolean;
  window_closes_at: string;
};

type Analysis = {
  intent: string;
  plusOnes: number;
  dietary: string[];
};

const STATUS_COLORS: Record<string, string> = {
  attending: "bg-green-100 text-green-700",
  seated: "bg-emerald-100 text-emerald-700",
  declined: "bg-red-100 text-red-700",
  waitlisted: "bg-yellow-100 text-yellow-700",
  pending: "bg-stone-100 text-stone-500",
};

export default function AdminPage() {
  const [secret, setSecret] = useState("");
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState("");

  const [events, setEvents] = useState<Event[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [selectedEvent, setSelectedEvent] = useState("");
  const [selectedGuest, setSelectedGuest] = useState("");
  const [replyText, setReplyText] = useState("");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ action: string; analysis?: Analysis } | null>(null);
  const [triggerMsg, setTriggerMsg] = useState("");

  const storedSecret = typeof window !== "undefined"
    ? (sessionStorage.getItem("admin_secret") ?? "") : "";

  async function loadData(s: string) {
    const res = await fetch("/api/admin/events", {
      headers: { "x-admin-secret": s },
    });
    if (!res.ok) return false;
    const data = await res.json();
    setEvents(data.events);
    setGuests(data.guests);
    return true;
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    const ok = await loadData(secret);
    if (ok) {
      sessionStorage.setItem("admin_secret", secret);
      setAuthed(true);
      setAuthError("");
    } else {
      setAuthError("Wrong password.");
    }
  }

  useEffect(() => {
    if (storedSecret) {
      loadData(storedSecret).then((ok) => {
        if (ok) { setSecret(storedSecret); setAuthed(true); }
      });
    }
  }, []);

  const eventGuests = guests.filter((g) => g.event_id === selectedEvent);
  const currentSecret = secret || storedSecret;

  async function simulateReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEvent || !selectedGuest || !replyText.trim()) return;
    setLoading(true);
    setResult(null);
    const res = await fetch("/api/admin/simulate-reply", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-secret": currentSecret },
      body: JSON.stringify({ eventId: selectedEvent, guestId: selectedGuest, replyText }),
    });
    const data = await res.json();
    setResult(data);
    setLoading(false);
    // Reload guest list
    await loadData(currentSecret);
  }

  async function trigger(action: "reminders" | "close") {
    if (!selectedEvent) return;
    setTriggerMsg("");
    const res = await fetch("/api/admin/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-secret": currentSecret },
      body: JSON.stringify({ eventId: selectedEvent, action }),
    });
    const data = await res.json();
    if (action === "reminders") {
      setTriggerMsg(`Reminder sent to ${data.reminded ?? 0} guest(s).`);
    } else {
      setTriggerMsg(
        data.ok
          ? `Event closed. Seated: ${data.seated}, Waitlisted: ${data.waitlisted}, Total: ${data.totalSeated}`
          : `Error: ${data.error}`
      );
    }
    await loadData(currentSecret);
  }

  if (!authed) {
    return (
      <main className="min-h-screen bg-stone-50 flex items-center justify-center px-4">
        <form onSubmit={handleAuth} className="bg-white border border-stone-200 rounded-xl p-8 w-full max-w-sm space-y-4">
          <h1 className="text-xl font-bold text-stone-900">Admin Panel</h1>
          <p className="text-stone-500 text-sm">Enter the admin password to continue.</p>
          <input
            type="password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="Admin password"
            className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-stone-400"
          />
          {authError && <p className="text-red-600 text-sm">{authError}</p>}
          <button
            type="submit"
            className="w-full bg-stone-900 text-white rounded-lg py-2 text-sm font-medium hover:bg-stone-700"
          >
            Sign in
          </button>
        </form>
      </main>
    );
  }

  const ev = events.find((e) => e.event_id === selectedEvent);

  return (
    <main className="min-h-screen bg-stone-50 px-4 py-10">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <Link href="/" className="text-sm text-stone-400 hover:text-stone-600">← Basil & Brass</Link>
            <h1 className="text-2xl font-bold text-stone-900 mt-1">Admin Panel</h1>
          </div>
          <button
            onClick={() => { sessionStorage.removeItem("admin_secret"); setAuthed(false); }}
            className="text-sm text-stone-400 hover:text-stone-600 underline"
          >
            Sign out
          </button>
        </div>

        {/* Event picker */}
        <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
          <h2 className="font-semibold text-stone-800">Select Event</h2>
          <select
            value={selectedEvent}
            onChange={(e) => { setSelectedEvent(e.target.value); setSelectedGuest(""); setResult(null); setTriggerMsg(""); }}
            className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm focus:outline-none"
          >
            <option value="">— choose an event —</option>
            {events.map((ev) => (
              <option key={ev.event_id} value={ev.event_id}>
                {ev.event_name} ({ev.event_id}){ev.closed ? " [CLOSED]" : ""}
              </option>
            ))}
          </select>

          {ev && (
            <div className="text-xs text-stone-500 space-y-0.5">
              <p>Capacity: {ev.venue_capacity} · Host: {ev.host_email}</p>
              <p>Window closes: {new Date(ev.window_closes_at).toLocaleString()}</p>
            </div>
          )}

          {selectedEvent && (
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => trigger("reminders")}
                className="flex-1 border border-stone-300 rounded-lg py-2 text-sm font-medium hover:bg-stone-50"
              >
                Send Reminders
              </button>
              <button
                onClick={() => trigger("close")}
                className="flex-1 bg-stone-900 text-white rounded-lg py-2 text-sm font-medium hover:bg-stone-700"
              >
                Close Event & Allocate Seats
              </button>
            </div>
          )}

          {triggerMsg && (
            <p className="text-sm text-stone-700 bg-stone-50 border border-stone-200 rounded-lg px-4 py-2">
              {triggerMsg}
            </p>
          )}
        </div>

        {/* Guest status table */}
        {eventGuests.length > 0 && (
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <h2 className="font-semibold text-stone-800">Guest Status</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-stone-400 uppercase tracking-wide border-b border-stone-100">
                    <th className="pb-2 pr-4">Guest</th>
                    <th className="pb-2 pr-4">VIP</th>
                    <th className="pb-2 pr-4">Status</th>
                    <th className="pb-2 pr-4">+1s</th>
                    <th className="pb-2">Dietary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {eventGuests.map((g) => {
                    const statusKey = g.status ?? "pending";
                    return (
                      <tr key={g.id} className="hover:bg-stone-50">
                        <td className="py-2 pr-4">
                          <p className="font-medium text-stone-900">{g.name}</p>
                          <p className="text-stone-400 text-xs">{g.email}</p>
                        </td>
                        <td className="py-2 pr-4">{g.vip ? "★ VIP" : "—"}</td>
                        <td className="py-2 pr-4">
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLORS[statusKey] ?? "bg-stone-100 text-stone-500"}`}>
                            {g.awaiting_clarification ? "clarifying" : statusKey}
                          </span>
                        </td>
                        <td className="py-2 pr-4">{g.plus_ones ?? 0}</td>
                        <td className="py-2 text-stone-500">{(g.dietary ?? []).join(", ") || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Simulate reply */}
        {selectedEvent && (
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <h2 className="font-semibold text-stone-800">Simulate Guest Reply</h2>
            <form onSubmit={simulateReply} className="space-y-3">
              <select
                value={selectedGuest}
                onChange={(e) => setSelectedGuest(e.target.value)}
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm focus:outline-none"
              >
                <option value="">— select a guest —</option>
                {eventGuests.map((g) => (
                  <option key={g.guest_id} value={g.guest_id}>
                    {g.name} ({g.guest_id}){g.vip ? " ★" : ""}
                  </option>
                ))}
              </select>

              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder='e.g. "Yes I'll be there! Bringing my wife, she's vegetarian."'
                rows={4}
                className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm focus:outline-none resize-none"
              />

              <button
                type="submit"
                disabled={loading || !selectedGuest || !replyText.trim()}
                className="w-full bg-stone-900 text-white rounded-lg py-2 text-sm font-medium hover:bg-stone-700 disabled:opacity-40"
              >
                {loading ? "Analysing with Gemini…" : "Simulate Reply"}
              </button>
            </form>

            {result && (
              <div className="bg-stone-50 border border-stone-200 rounded-lg p-4 space-y-2 text-sm">
                <p className="font-semibold text-stone-800">
                  Action: <span className="font-normal">{result.action}</span>
                </p>
                {result.analysis && (
                  <>
                    <p>Intent: <strong>{result.analysis.intent}</strong></p>
                    <p>Plus-ones: <strong>{result.analysis.plusOnes}</strong></p>
                    <p>Dietary: <strong>{result.analysis.dietary?.join(", ") || "none"}</strong></p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
