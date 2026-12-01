import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-stone-50 flex flex-col items-center justify-center px-4">
      <div className="max-w-lg w-full text-center space-y-6">
        {/* Logo / wordmark */}
        <div className="space-y-1">
          <h1 className="text-4xl font-bold tracking-tight text-stone-900">
            Basil &amp; Brass
          </h1>
          <p className="text-stone-500 text-lg">RSVP Management System</p>
        </div>

        {/* Value prop */}
        <p className="text-stone-600 text-base leading-relaxed">
          Upload your guest list and let the system handle invitations,
          reminders, and a reliable final headcount — automatically.
        </p>

        {/* CTA */}
        <Link
          href="/upload"
          className="inline-block bg-stone-900 text-white px-8 py-3 rounded-lg text-base font-medium hover:bg-stone-700 transition-colors"
        >
          Upload Guest List →
        </Link>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-stone-200">
          <div>
            <p className="text-2xl font-bold text-stone-900">15</p>
            <p className="text-xs text-stone-500 mt-0.5">events / month</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-stone-900">120</p>
            <p className="text-xs text-stone-500 mt-0.5">guests / event</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-stone-900">0</p>
            <p className="text-xs text-stone-500 mt-0.5">manual follow-ups</p>
          </div>
        </div>
      </div>
    </main>
  );
}
