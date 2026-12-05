import { notFound, redirect } from "next/navigation";
import { sql, type ChurchEvent } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { dateRange, money, timeRange } from "@/lib/format";
import { registeredPeople, registrationClosed } from "@/lib/events";
import { getStripe, recordCheckout, stripeCurrency } from "@/lib/stripe";
import { registerForEvent } from "@/app/actions/public-events";
import { btn, Flash, input, label } from "@/components/ui";

// The public page for an event: what, when and where, and a form to register (and pay).
export default async function PublicEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string; done?: string; checkout?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const [event] = await sql<(ChurchEvent & { room: string | null })[]>`
    SELECT e.*, f.name AS room FROM events e LEFT JOIN facilities f ON f.id = e.facility_id WHERE e.public_token = ${token}`;
  if (!event) notFound();

  // Back from Stripe Checkout: record the payment now rather than waiting for the webhook.
  const stripe = getStripe();
  if (sp.checkout && stripe) {
    let paid = false;
    try {
      const session = await stripe.checkout.sessions.retrieve(sp.checkout);
      const [r] = await sql`
        SELECT 1 FROM event_registrations WHERE id = ${Number(session.metadata?.registration_id) || 0} AND event_id = ${event.id}`;
      if (r && session.payment_status === "paid") {
        await recordCheckout(session);
        paid = true;
      }
    } catch {
      // Unknown session: fall through to the "registered" message without claiming payment.
    }
    redirect(`/e/${token}?done=${paid ? "paid" : "unpaid"}`);
  }

  const { churchName, currency } = await getSettings();
  const closed = registrationClosed(event, await registeredPeople(event.id));
  const online = event.fee > 0 && stripe !== null && (await stripeCurrency()) !== null;
  const where = event.room ?? event.location;
  const when = [dateRange(event.starts_on, event.ends_on), timeRange(event.start_time, event.end_time)].filter(Boolean).join(", ");

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <div className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{churchName}</div>
        <h1 className="mt-1 text-xl font-bold">{event.title}</h1>
        <dl className="mt-3 space-y-1 text-sm text-stone-700">
          <div><dt className="inline text-stone-500">When: </dt><dd className="inline">{when}</dd></div>
          {where && <div><dt className="inline text-stone-500">Where: </dt><dd className="inline">{where}</dd></div>}
          {event.fee > 0 && <div><dt className="inline text-stone-500">Cost: </dt><dd className="inline">{money(event.fee, currency)} per person</dd></div>}
          {event.contact_name && (
            <div>
              <dt className="inline text-stone-500">Contact: </dt>
              <dd className="inline">
                {event.contact_name}
                {event.contact_phone && <> · <a href={`tel:${event.contact_phone}`} className="text-indigo-700 hover:underline">{event.contact_phone}</a></>}
              </dd>
            </div>
          )}
        </dl>
        {event.description && <p className="mt-3 whitespace-pre-wrap text-sm text-stone-600">{event.description}</p>}

        <div className="mt-6 border-t border-stone-100 pt-5">
          {sp.done ? (
            <div className="space-y-2 text-sm">
              <h2 className="text-lg font-semibold">You&apos;re registered. Thank you!</h2>
              {sp.done === "paid" && <p className="text-emerald-700">Your payment was received.</p>}
              {sp.done === "unpaid" && event.fee > 0 && (
                <p className="text-stone-600">Please pay at the event or at the church office.</p>
              )}
              <p className="text-stone-600">We look forward to seeing you.</p>
            </div>
          ) : closed ? (
            <p className="text-sm font-medium text-stone-600">{closed}</p>
          ) : (
            <form action={registerForEvent.bind(null, token)} className="space-y-4">
              <h2 className="text-lg font-semibold">Register</h2>
              <Flash error={sp.error} />
              <div>
                <label className={label}>Your name *</label>
                <input name="full_name" required className={input} autoComplete="name" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={label}>Phone</label>
                  <input name="phone" type="tel" className={input} autoComplete="tel" />
                </div>
                <div>
                  <label className={label}>Email</label>
                  <input name="email" type="email" className={input} autoComplete="email" />
                </div>
              </div>
              <div>
                <label className={label}>How many people (including you)?</label>
                <input name="people" type="number" min="1" max="20" defaultValue="1" className={`${input} w-24`} />
              </div>
              <button className={`${btn} w-full`}>{online ? "Register and pay" : "Register"}</button>
              {event.fee > 0 && (
                <p className="text-center text-xs text-stone-500">
                  {online ? "You'll pay by card on a secure Stripe page." : "Please pay at the event or at the church office."}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
