import "server-only";
import Stripe from "stripe";
import { sql } from "./db";
import { getSettings } from "./settings";
import { today } from "./format";

// Set STRIPE_SECRET_KEY (and STRIPE_WEBHOOK_SECRET for the webhook) in .env.local to turn on online payments.
let client: Stripe | null = null;
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  client ??= new Stripe(key);
  return client;
}

// Currencies Stripe charges in whole units rather than cents.
const ZERO_DECIMAL = new Set([
  "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf",
]);

/** Stripe needs an ISO currency code, so online payments only work when the currency setting is one (e.g. USD). */
export async function stripeCurrency() {
  const c = (await getSettings()).currency.trim().toLowerCase();
  return /^[a-z]{3}$/.test(c) ? c : null;
}

export function toMinorUnits(amount: number, currency: string) {
  return Math.round(ZERO_DECIMAL.has(currency) ? amount : amount * 100);
}

/** "2026-01:500,2026-02:500" — the months a checkout pays for, kept in its metadata. */
export function encodeMonths(months: { period: string; short: number }[]) {
  return months.map((m) => `${m.period}:${m.short}`).join(",");
}

function decodeMonths(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .filter(Boolean)
    .map((part) => {
      const [period, amount] = part.split(":");
      return { period, amount: Number(amount) };
    })
    .filter((m) => /^\d{4}-\d{2}$/.test(m.period) && m.amount > 0);
}

/**
 * Records the monthly payments for a paid Checkout Session. Safe to call more than once for the
 * same session (the webhook and the member's return to the portal both call it).
 */
export async function recordCheckout(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return false;
  if (session.metadata?.kind === "event") return recordEventCheckout(session);
  const months = decodeMonths(session.metadata?.months);
  const memberId = Number(session.metadata?.member_id);
  const reference =
    typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? session.id);
  const total = months.reduce((s, m) => s + m.amount, 0);

  return sql.begin(async (tx) => {
    const [member] = await tx`SELECT id FROM members WHERE id = ${memberId}`;
    const inserted = await tx`
      INSERT INTO online_payments (session_id, member_id, amount)
      VALUES (${session.id}, ${member ? memberId : null}, ${total})
      ON CONFLICT (session_id) DO NOTHING`;
    if (!inserted.count || !member) return false;
    for (const m of months) {
      await tx`
        INSERT INTO payments (member_id, period, amount, paid_on, method, reference, note)
        VALUES (${memberId}, ${m.period}, ${m.amount}, ${today()}, 'Online (card)', ${reference},
                'Paid by the member through the portal')`;
    }
    return true;
  });
}

/** Adds a paid event-registration checkout to what the registration has paid; safe to repeat. */
async function recordEventCheckout(session: Stripe.Checkout.Session) {
  const registrationId = Number(session.metadata?.registration_id);
  const amount = Number(session.metadata?.amount);
  if (!(amount > 0)) return false;

  return sql.begin(async (tx) => {
    const [r] = await tx<{ id: number; member_id: number | null }[]>`
      SELECT id, member_id FROM event_registrations WHERE id = ${registrationId}`;
    const inserted = await tx`
      INSERT INTO online_payments (session_id, member_id, amount, registration_id)
      VALUES (${session.id}, ${r?.member_id ?? null}, ${amount}, ${r?.id ?? null})
      ON CONFLICT (session_id) DO NOTHING`;
    if (!inserted.count || !r) return false;
    await tx`
      UPDATE event_registrations
      SET amount_paid = amount_paid + ${amount}, paid_on = ${today()}, payment_method = 'Online (card)'
      WHERE id = ${r.id}`;
    return true;
  });
}
