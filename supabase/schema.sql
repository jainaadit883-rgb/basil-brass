-- Run this in Supabase: Dashboard → SQL Editor → New query → paste → Run

-- ── Events ───────────────────────────────────────────────────────────────────
create table if not exists events (
  id                    uuid primary key default gen_random_uuid(),
  event_id              text unique not null,          -- e.g. EV-01
  event_name            text not null,
  venue_capacity        int not null,
  host_email            text not null,
  reminder_gap_minutes  int not null,
  rsvp_window_minutes   int not null,
  window_closes_at      timestamptz not null,
  closed                boolean not null default false,
  created_at            timestamptz not null default now()
);

-- ── Guests ───────────────────────────────────────────────────────────────────
create table if not exists guests (
  id                    uuid primary key default gen_random_uuid(),
  event_id              text not null references events(event_id) on delete cascade,
  guest_id              text not null,                 -- e.g. G001
  name                  text not null,
  email                 text not null,
  vip                   boolean not null default false,
  roster_order          int not null,                  -- original row order from Excel
  status                text not null default 'pending',
  -- status values: pending | attending | declined | waitlisted | no_reply | unclear
  plus_ones             int not null default 0,
  dietary               text[] not null default '{}',
  reminder_count        int not null default 0,
  awaiting_clarification boolean not null default false,
  opted_out             boolean not null default false,
  clear_attending_at    timestamptz,                   -- when they gave a clear yes (for seating order)
  created_at            timestamptz not null default now(),
  unique(event_id, guest_id)
);

-- ── Email log ─────────────────────────────────────────────────────────────────
create table if not exists email_log (
  id            uuid primary key default gen_random_uuid(),
  event_id      text not null,
  guest_id      text,                                  -- null for host emails
  direction     text not null,                         -- outbound | inbound
  message_id    text unique,                           -- Postmark message ID (idempotency)
  subject       text not null,
  to_email      text not null,
  from_email    text not null,
  body          text not null,
  created_at    timestamptz not null default now()
);
