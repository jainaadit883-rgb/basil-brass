/**
 * qstash.ts
 * Schedules delayed HTTP calls via Upstash QStash.
 */

const QSTASH_URL = process.env.QSTASH_URL!;
const QSTASH_TOKEN = process.env.QSTASH_TOKEN!;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL!;

/**
 * Schedule a POST to one of our internal API routes after `delaySeconds`.
 * QStash will retry on failure, so our handlers must be idempotent.
 */
export async function schedule(opts: {
  path: string;              // e.g. "/api/reminders"
  body: Record<string, unknown>;
  delaySeconds: number;
}): Promise<void> {
  const destination = `${APP_URL}${opts.path}`;

  const res = await fetch(`${QSTASH_URL}/v2/publish/${destination}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${QSTASH_TOKEN}`,
      "Content-Type": "application/json",
      "Upstash-Delay": `${opts.delaySeconds}s`,
      // Retry up to 3 times on failure
      "Upstash-Retries": "3",
    },
    body: JSON.stringify(opts.body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`QStash schedule failed: ${res.status} ${text}`);
  }
}
