export interface AttendingGuest {
  id: number;
  guest_id: string;
  name: string;
  email: string;
  vip: boolean;
  roster_order: number;
  plus_ones: number;
  dietary: string[];
}

export interface SeatingResult {
  seated: AttendingGuest[];
  waitlisted: AttendingGuest[];
}

/**
 * Pure seat allocator — VIPs first, then by roster order.
 * plus_ones counts additional guests (not the guest themselves).
 */
export function allocateSeats(
  guests: AttendingGuest[],
  venueCapacity: number
): SeatingResult {
  const sorted = [...guests].sort((a, b) => {
    if (a.vip !== b.vip) return a.vip ? -1 : 1;
    return a.roster_order - b.roster_order;
  });

  const seated: AttendingGuest[] = [];
  const waitlisted: AttendingGuest[] = [];
  let remaining = venueCapacity;

  for (const guest of sorted) {
    const needed = 1 + guest.plus_ones;
    if (remaining >= needed) {
      seated.push(guest);
      remaining -= needed;
    } else {
      waitlisted.push(guest);
    }
  }

  return { seated, waitlisted };
}
