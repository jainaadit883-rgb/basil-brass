# Basil & Brass RSVP System

An automated event RSVP platform built with **Next.js 15**, **Supabase**, **Resend**, **Upstash QStash**, and **Google Gemini AI**.

Hosts upload an Excel guest list. The system sends invitations, interprets guest replies in natural language using AI, enforces venue capacity with VIP-first seating, and delivers a final headcount report — all automatically.

**Live demo:** https://basil-brass-ashy.vercel.app

---

## Full System Flow

```mermaid
flowchart TD
    A([Host uploads .xlsx]) --> B[/api/upload]
    B --> C[(Supabase DB\nevents + guests)]
    B --> D[Resend\nSends invitation emails]
    B --> E[QStash\nSchedules reminder + close]

    D -->|Reply-To = Postmark inbound address| F([Guest replies by email])
    F --> G[/api/inbound\nPostmark webhook]
    G --> H[Google Gemini AI\nInterprets reply]
    H -->|attending / declining\nunclear / opt_out| I{Business rules}

    I -->|attending| J[(Update guest status\nplus_ones + dietary)]
    I -->|declining| K[(Mark declined)]
    I -->|opt_out| L[(Mark opted_out)]
    I -->|unclear — 1st time| M[Send clarification email]
    I -->|unclear — 2nd time| K

    E -->|after reminder_gap_minutes| N[/api/reminders]
    N --> O[Send reminder to\nnon-responders]

    E -->|after rsvp_window_minutes| P[/api/close]
    P --> Q[VIP-first seat allocation\nlib/seating.ts]
    Q -->|fits| R[(status = seated)]
    Q -->|overflow| S[(status = waitlisted)]
    S --> T[Send waitlist email]
    P --> U[VIP no-show → escalation\nemail to host]
    P --> V[Final headcount\nemail to host]

    C --> W[/event/id/seating\nLive seating page]
    W -->|Supabase Realtime| W
```

---

## Pages

| Route | Description |
|---|---|
| `/` | Home — links to upload and admin |
| `/upload` | Drag-and-drop Excel upload with live validation |
| `/admin` | Admin panel — simulate replies, trigger reminders/close |
| `/event/[id]/seating` | Live seating plan with real-time updates |

## API Routes

| Route | Triggered by | Description |
|---|---|---|
| `POST /api/upload` | Host uploads file | Parses Excel, saves to DB, sends invitations, schedules QStash jobs |
| `POST /api/inbound` | Postmark webhook | Receives guest reply, calls Gemini, applies rules, updates DB |
| `POST /api/reminders` | QStash (scheduled) | Sends reminder emails to non-responders |
| `POST /api/close` | QStash (scheduled) | Closes event, allocates seats, sends waitlist/escalation/headcount emails |
| `GET /api/admin/events` | Admin page | Returns all events and guests |
| `POST /api/admin/simulate-reply` | Admin page | Simulates a guest reply through Gemini without a real email |
| `POST /api/admin/trigger` | Admin page | Manually fires /api/reminders or /api/close |

---

## Status Mapping Decisions

| Status | Meaning | Why |
|---|---|---|
| `null` | Pending — no reply yet | Default on guest creation |
| `attending` | Confirmed attending (pre-close) | Guest clearly said yes; plus_ones and dietary recorded |
| `declined` | Declined or no-show | Guest said no, or second unclear reply, or non-VIP with no reply at close |
| `seated` | Allocated a seat after close | VIP-first, then roster order; party size (1 + plus_ones) must fit remaining capacity |
| `waitlisted` | Attending but no seats left | Sent waitlist email; would be promoted if capacity increases |

**Why VIPs get priority:** VIP guests are listed first regardless of roster order. This ensures important attendees are never bumped by later-added general guests.

**Why unclear replies get one clarification:** A single ambiguous reply (e.g. "Sounds great!") may be a genuine mistake. We send one clarification email. A second unclear reply is treated as a soft decline — the guest is not attending.

**Why VIP no-shows are escalated instead of auto-declined:** A VIP not responding may indicate a delivery issue or scheduling conflict. The host receives an escalation email to follow up personally, rather than the system silently marking them absent.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 App Router + TypeScript |
| Database | Supabase (Postgres) |
| Email sending | Resend |
| Email receiving | Postmark (inbound webhook) |
| AI reply parsing | Google Gemini 1.5 Flash |
| Job scheduling | Upstash QStash |
| Realtime UI | Supabase Realtime |
| Deployment | Vercel |
| Excel parsing | SheetJS (xlsx) + Zod |

---

## Environment Variables

Create a `.env.local` file with:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
POSTMARK_SERVER_TOKEN=
POSTMARK_FROM_EMAIL=
POSTMARK_INBOUND_ADDRESS=
RESEND_API_KEY=
GEMINI_API_KEY=
QSTASH_URL=
QSTASH_TOKEN=
NEXT_PUBLIC_APP_URL=
```

---

## Local Setup

```bash
git clone https://github.com/jainaadit883-rgb/basil-brass.git
cd basil-brass
npm install
cp .env.example .env.local
# Fill in your keys in .env.local
npm run dev
```

Then open http://localhost:3000.

### Database setup

Run `supabase/schema.sql` in your Supabase SQL Editor, then:

```sql
-- Disable RLS (dev only)
alter table events disable row level security;
alter table guests disable row level security;
alter table email_log disable row level security;

-- Grant access
grant all on events, guests, email_log to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- Enable Realtime
alter publication supabase_realtime add table guests;
```

---

## Testing

Generate a fresh test file (unique event ID, real email addresses):

```bash
node test-cases/new-test.mjs
```

Upload the generated `.xlsx` at `/upload`, then use the `/admin` panel to simulate guest replies and trigger the close sequence.

---

## Project Structure

```
basil-brass/
├── app/
│   ├── page.tsx                        # Home
│   ├── upload/page.tsx                 # Upload UI
│   ├── admin/page.tsx                  # Admin panel
│   ├── event/[id]/seating/page.tsx     # Live seating
│   └── api/
│       ├── upload/route.ts
│       ├── inbound/route.ts
│       ├── reminders/route.ts
│       ├── close/route.ts
│       └── admin/
│           ├── events/route.ts
│           ├── simulate-reply/route.ts
│           └── trigger/route.ts
├── lib/
│   ├── supabase.ts
│   ├── email.ts
│   ├── gemini.ts
│   ├── seating.ts
│   └── qstash.ts
├── supabase/schema.sql
└── test-cases/
    ├── new-test.mjs                    # Generate fresh test file
    └── *.xlsx                          # Validation test cases
```
