import "server-only";
import { sql, type ChurchEvent, type EventRegistration } from "./db";
import { today } from "./format";
import { baseUrl } from "./portal";
import { getStripe, stripeCurrency, toMinorUnits } from "./stripe";

type Slot = { starts_on: string; ends_on: string; start_time: string | null; end_time: string | null };

// Times repeat on each day of a multi-day slot; a slot without times takes the whole day.
const overlaps = (a: Slot, b: Slot) =>
  a.starts_on <= b.ends_on &&
  b.starts_on <= a.ends_on &&
  (a.start_time ?? "00:00") < (b.end_time ?? "24:00") &&
  (b.start_time ?? "00:00") < (a.end_time ?? "24:00");

/** The event or booking already in the room at that time, or null when the room is free. */
export async function roomClash(facilityId: number, slot: Slot, except: { eventId?: number; bookingId?: number } = {}) {
  const taken = await sql<(Slot & { title: string })[]>`
    SELECT title, starts_on, ends_on, start_time, end_time FROM events
    WHERE facility_id = ${facilityId} AND id != ${except.eventId ?? 0}
      AND starts_on <= ${slot.ends_on} AND ends_on >= ${slot.starts_on}
    UNION ALL
    SELECT title, booked_on, booked_on, start_time, end_time FROM facility_bookings
    WHERE facility_id = ${facilityId} AND id != ${except.bookingId ?? 0}
      AND booked_on BETWEEN ${slot.starts_on} AND ${slot.ends_on}`;
  return taken.find((t) => overlaps(slot, t)) ?? null;
}

/** How many people have registered (counting those they bring). */
export async function registeredPeople(eventId: number) {
  const [{ n }] = await sql<{ n: number }[]>`
    SELECT COALESCE(SUM(people), 0)::int AS n FROM event_registrations WHERE event_id = ${eventId}`;
  return n;
}

/** Why people can't register right now, or null when they can. */
export function registrationClosed(event: ChurchEvent, registered: number, people = 1) {
  if (!event.registration) return "Registration isn't open for this event.";
  if (event.ends_on < today()) return "This event has already taken place.";
  if (event.capacity !== null && registered + people > event.capacity) {
    const left = Math.max(0, event.capacity - registered);
    return left === 0 ? "Sorry, this event is full." : `Sorry, only ${left} ${left === 1 ? "place is" : "places are"} left.`;
  }
  return null;
}

export const stillOwed = (r: Pick<EventRegistration, "amount_due" | "amount_paid">) =>
  Math.max(0, Math.round((r.amount_due - r.amount_paid) * 100) / 100);

/**
 * A Stripe Checkout page for what is still owed on a registration, or null when online payment
 * isn't set up or nothing is owed. Stripe sends the payer back to `returnPath` with ?checkout=<id>.
 */
export async function eventCheckoutUrl(registrationId: number, returnPath: string) {
  const stripe = getStripe();
  const currency = await stripeCurrency();
  if (!stripe || !currency) return null;
  const [r] = await sql<(EventRegistration & { title: string })[]>`
    SELECT r.*, e.title FROM event_registrations r JOIN events e ON e.id = r.event_id WHERE r.id = ${registrationId}`;
  const amount = r ? stillOwed(r) : 0;
  if (amount <= 0) return null;
  const base = await baseUrl();
  const session = await stripe.checkout.sessions
    .create({
      mode: "payment",
      line_items: [{
        quantity: 1,
        price_data: {
          currency,
          unit_amount: toMinorUnits(amount, currency),
          product_data: { name: `${r.title} – ${r.full_name}${r.people > 1 ? ` + ${r.people - 1}` : ""}` },
        },
      }],
      customer_email: r.email ?? undefined,
      metadata: {
        kind: "event",
        registration_id: String(r.id),
        amount: String(amount),
        ...(r.member_id && { member_id: String(r.member_id) }),
      },
      success_url: `${base}${returnPath}?checkout={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}${returnPath}?error=${encodeURIComponent("Payment cancelled.")}`,
    })
    .catch((err) => {
      console.error("Stripe checkout failed", err);
      return null;
    });
  return session?.url ?? null;
}
