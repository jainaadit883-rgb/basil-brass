"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase-browser";

type Guest = {
  id: number;
  guest_id: string;
  name: string;
  email: string;
  vip: boolean;
  status: string | null;
  plus_ones: number;
  dietary: string[];
  roster_order: number;
};

type Event = {
  event_id: string;
  event_name: string;
  venue_capacity: number;
  host_email: string;
  closed: boolean;
  window_closes_at: string;
};

const STATUS_LABEL: Record<string, string> = {
  seated: "Seated",
  attending: "Attending",
  waitlisted: "Waitlisted",
  declined: "Declined",
  pending: "Pending",
};

const STATUS_COLOR: Record<string, string> = {
  seated: "border-emerald-300 bg-emerald-50",
  attending: "border-blue-300 bg-blue-50",
  waitlisted: "border-yellow-300 bg-yellow-50",
  declined: "border-red-200 bg-red-50",
  pending: "border-stone-200 bg-white",
};

const BADGE_COLOR: Record<string, string> = {
  seated: "bg-emerald-100 text-emerald-700",
  attending: "bg-blue-100 text-blue-700",
  waitlisted: "bg-yellow-100 text-yellow-700",
  declined: "bg-red-100 text-red-600",
  pending: "bg-stone-100 text-stone-500",
};

export default function SeatingPage() {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<Event | null>(null);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  async function loadData() {
    const [{ data: ev }, { data: gs }] = await Promise.all([
      supabase.from("events").select("*").eq("event_id", id).single(),
      supabase.from("guests").select("*").eq("event_id", id).order("roster_order"),
    ]);
    if (ev) setEvent(ev);
    if (gs) setGuests(gs);
    setLoading(false);
    setLastUpdated(new Date());
  }

  useEffect(() => {
    loadData();

    // Supabase Realtime subscription
    const channel = supabase
      .channel(`seating-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "guests", filter: `event_id=eq.${id}` },
        (payload) => {
          setGuests((prev) => {
            if (payload.eventType === "DELETE") {
              return prev.filter((g) => g.id !== (payload.old as Guest).id);
            }
            const updated = payload.new as Guest;
            const exists = prev.find((g) => g.id === updated.id);
            if (exists) return prev.map((g) => (g.id === updated.id ? updated : g));
            return [...prev, updated];
          });
          setLastUpdated(new Date());
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [id]);

  if (loading) {
    return (
      <main className="min-h-screen bg-stone-50 flex items-center justify-center">
        <p className="text-stone-400">Loading…</p>
      </main>
    );
  }

  if (!event) {
    return (
      <main className="min-h-screen bg-stone-50 flex items-center justify-center">
        <p className="text-stone-500">Event not found.</p>
      </main>
    );
  }

  const seated = guests.filter((g) => g.status === "seated");
  const attending = guests.filter((g) => g.status === "attending");
  const waitlisted = guests.filter((g) => g.status === "waitlisted");
  const declined = guests.filter((g) => g.status === "declined");
  const pending = guests.filter((g) => g.status === null);

  const seatedTotal = seated.reduce((sum, g) => sum + 1 + (g.plus_ones ?? 0), 0);
  const capacityPct = Math.min(100, Math.round((seatedTotal / event.venue_capacity) * 100));

  const sections: { key: string; list: Guest[] }[] = [
    { key: "seated", list: seated },
    { key: "attending", list: attending },
    { key: "waitlisted", list: waitlisted },
    { key: "pending", list: pending },
    { key: "declined", list: declined },
  ];

  return (
    <main className="min-h-screen bg-stone-50 px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-8">

        {/* Header */}
        <div>
          <Link href="/" className="text-sm text-stone-400 hover:text-stone-600">
            ← Basil & Brass
          </Link>
          <div className="flex items-start justify-between mt-2">
            <div>
              <h1 className="text-2xl font-bold text-stone-900">{event.event_name}</h1>
              <p className="text-stone-400 text-sm">{event.event_id}</p>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
              {event.closed && (
                <span className="text-xs font-medium text-stone-500 bg-stone-100 border border-stone-200 rounded-full px-2.5 py-1">
                  Closed
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Capacity bar */}
        <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-stone-700">Venue capacity</span>
            <span className="text-stone-500">
              {seatedTotal} / {event.venue_capacity} seats filled
            </span>
          </div>
          <div className="w-full bg-stone-100 rounded-full h-3 overflow-hidden">
            <div
              className="h-3 rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${capacityPct}%` }}
            />
          </div>
          <div className="flex gap-4 text-xs text-stone-500 pt-1">
            <span>Seated: <strong className="text-stone-800">{seated.length}</strong></span>
            <span>Attending: <strong className="text-stone-800">{attending.length}</strong></span>
            <span>Waitlisted: <strong className="text-stone-800">{waitlisted.length}</strong></span>
            <span>Pending: <strong className="text-stone-800">{pending.length}</strong></span>
          </div>
          <p className="text-xs text-stone-400">
            Updated {lastUpdated.toLocaleTimeString()}
          </p>
        </div>

        {/* Guest sections */}
        {sections.map(({ key, list }) =>
          list.length === 0 ? null : (
            <div key={key} className="space-y-2">
              <h2 className="text-xs font-semibold text-stone-400 uppercase tracking-widest">
                {STATUS_LABEL[key]} ({list.length})
              </h2>
              <div className="grid gap-2">
                {list.map((g) => (
                  <div
                    key={g.id}
                    className={`border rounded-xl px-4 py-3 flex items-center justify-between ${STATUS_COLOR[key]}`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-stone-900 text-sm">{g.name}</span>
                        {g.vip && (
                          <span className="text-xs font-semibold text-amber-600 bg-amber-50 border border-amber-200 rounded-full px-1.5 py-0.5">
                            ★ VIP
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {(g.plus_ones ?? 0) > 0 && (
                          <span className="text-xs text-stone-500">+{g.plus_ones} guest(s)</span>
                        )}
                        {(g.dietary ?? []).map((d, i) => (
                          <span key={i} className="text-xs bg-white border border-stone-200 text-stone-600 rounded-full px-2 py-0.5">
                            {d}
                          </span>
                        ))}
                      </div>
                    </div>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${BADGE_COLOR[key]}`}>
                      {STATUS_LABEL[key]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </div>
    </main>
  );
}
