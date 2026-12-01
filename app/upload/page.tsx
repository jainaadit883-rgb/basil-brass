"use client";

import { useState, useRef } from "react";
import Link from "next/link";

type Preview = {
  eventId: string;
  eventName: string;
  venueCapacity: number;
  hostEmail: string;
  reminderGapMinutes: number;
  rsvpWindowMinutes: number;
  guestCount: number;
  vipCount: number;
  windowClosesAt: string;
};

type UploadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; errors: string[]; eventId: string | null }
  | { status: "success"; preview: Preview };

export default function UploadPage() {
  const [state, setState] = useState<UploadState>({ status: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setState({ status: "loading" });

    const form = new FormData();
    form.append("file", file);

    try {
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = await res.json();

      if (data.ok) {
        setState({ status: "success", preview: data.preview });
      } else {
        setState({
          status: "error",
          errors: data.errors ?? ["Unknown error."],
          eventId: data.eventId ?? null,
        });
      }
    } catch {
      setState({
        status: "error",
        errors: ["Could not reach the server. Please try again."],
        eventId: null,
      });
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function reset() {
    setState({ status: "idle" });
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <main className="min-h-screen bg-stone-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-xl w-full space-y-6">
        {/* Header */}
        <div>
          <Link href="/" className="text-sm text-stone-400 hover:text-stone-600">
            ← Basil &amp; Brass
          </Link>
          <h1 className="text-2xl font-bold text-stone-900 mt-2">
            Upload Guest List
          </h1>
          <p className="text-stone-500 text-sm mt-1">
            Excel file (.xlsx) with a <strong>guests</strong> sheet and an{" "}
            <strong>event</strong> sheet.
          </p>
        </div>

        {/* Drop zone — only shown when idle or loading */}
        {(state.status === "idle" || state.status === "loading") && (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="border-2 border-dashed border-stone-300 rounded-xl p-10 text-center bg-white cursor-pointer hover:border-stone-400 transition-colors"
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={handleChange}
            />
            {state.status === "loading" ? (
              <p className="text-stone-500 text-sm">Validating file…</p>
            ) : (
              <>
                <p className="text-stone-700 font-medium">
                  Drop your .xlsx file here
                </p>
                <p className="text-stone-400 text-sm mt-1">
                  or click to browse
                </p>
              </>
            )}
          </div>
        )}

        {/* Validation errors */}
        {state.status === "error" && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-red-800 font-semibold">
                  File has{" "}
                  {state.errors.length === 1
                    ? "1 error"
                    : `${state.errors.length} errors`}
                </h2>
                {state.eventId && (
                  <p className="text-red-500 text-xs mt-0.5">
                    Event ID read: {state.eventId}
                  </p>
                )}
              </div>
              <button
                onClick={reset}
                className="text-red-400 hover:text-red-600 text-sm underline shrink-0 ml-4"
              >
                Try again
              </button>
            </div>
            <ul className="space-y-1">
              {state.errors.map((e, i) => (
                <li key={i} className="text-red-700 text-sm flex gap-2">
                  <span className="shrink-0">•</span>
                  <span>{e}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Success preview */}
        {state.status === "success" && (
          <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <span className="inline-block bg-green-100 text-green-700 text-xs font-medium px-2 py-0.5 rounded-full mb-2">
                  File valid ✓
                </span>
                <h2 className="text-xl font-bold text-stone-900">
                  {state.preview.eventName}
                </h2>
                <p className="text-stone-400 text-sm">{state.preview.eventId}</p>
              </div>
              <button
                onClick={reset}
                className="text-stone-400 hover:text-stone-600 text-sm underline shrink-0 ml-4"
              >
                Upload different file
              </button>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Venue capacity" value={state.preview.venueCapacity} />
              <Stat label="Total guests" value={state.preview.guestCount} />
              <Stat label="VIP guests" value={state.preview.vipCount} />
              <Stat
                label="Non-VIP guests"
                value={state.preview.guestCount - state.preview.vipCount}
              />
              <Stat
                label="Reminder after"
                value={`${state.preview.reminderGapMinutes} min`}
              />
              <Stat
                label="RSVP window"
                value={`${state.preview.rsvpWindowMinutes} min`}
              />
            </div>

            <div className="text-sm text-stone-500 border-t border-stone-100 pt-4">
              Host: <span className="text-stone-700">{state.preview.hostEmail}</span>
            </div>

            <div className="border-t border-stone-100 pt-4 space-y-2">
              <p className="text-xs text-stone-400">
                Window closes:{" "}
                <span className="text-stone-600">
                  {new Date(state.preview.windowClosesAt).toLocaleString()}
                </span>
              </p>
              <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3">
                <p className="text-green-800 text-sm font-medium">✓ Invitations sent!</p>
                <p className="text-green-600 text-xs mt-0.5">
                  All {state.preview.guestCount} guests have been emailed. Reminders and the
                  final headcount are scheduled automatically.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="bg-stone-50 rounded-lg px-4 py-3">
      <p className="text-xs text-stone-400 uppercase tracking-wide">{label}</p>
      <p className="text-lg font-semibold text-stone-900 mt-0.5">{value}</p>
    </div>
  );
}
