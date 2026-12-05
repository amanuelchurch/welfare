import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type ChurchEvent, type EventRegistration } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateRange, money, timeRange, today } from "@/lib/format";
import { registrationClosed, stillOwed } from "@/lib/events";
import { baseUrl, qrSvg } from "@/lib/portal";
import { rota } from "@/lib/volunteers";
import { addRegistration, recordEventPayment, removeRegistration, saveEventAttendance } from "@/app/actions/events";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icons";
import { Rota } from "@/components/rota";
import { btn, btnGhost, Card, Field, Flash, input, label, PageHeader, Section } from "@/components/ui";

const SOURCES = { admin: "added by the office", portal: "from their portal", public: "public link", "walk-in": "walk-in" };

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const [[event], registrations, members, serving, { currency }] = await Promise.all([
    sql<(ChurchEvent & { room: string | null; room_capacity: number | null })[]>`
      SELECT e.*, f.name AS room, f.capacity AS room_capacity
      FROM events e LEFT JOIN facilities f ON f.id = e.facility_id WHERE e.id = ${id}`,
    sql<EventRegistration[]>`SELECT * FROM event_registrations WHERE event_id = ${id} ORDER BY lower(full_name)`,
    sql<{ id: number; full_name: string }[]>`
      SELECT id, full_name FROM members m
      WHERE status = 'active' AND NOT EXISTS (SELECT 1 FROM event_registrations r WHERE r.event_id = ${id} AND r.member_id = m.id)
      ORDER BY lower(full_name)`,
    rota(sql`s.event_id = ${id}`),
    getSettings(),
  ]);
  if (!event) notFound();

  const people = registrations.reduce((s, r) => s + r.people, 0);
  const came = registrations.filter((r) => r.attended).reduce((s, r) => s + r.people, 0);
  const due = registrations.reduce((s, r) => s + r.amount_due, 0);
  const paid = registrations.reduce((s, r) => s + r.amount_paid, 0);
  const owing = registrations.filter((r) => stillOwed(r) > 0);
  const closed = registrationClosed(event, people);
  const publicUrl = `${await baseUrl()}/e/${event.public_token}`;
  const qr = event.registration ? await qrSvg(publicUrl) : null;
  const edit = `/events/${id}/edit`;
  const where = event.room ?? event.location;
  const when = [dateRange(event.starts_on, event.ends_on), timeRange(event.start_time, event.end_time)].filter(Boolean).join(", ");
  const charges = event.fee > 0 || paid > 0;

  const highlights = [
    { label: "Registered", value: `${people}${event.capacity ? ` of ${event.capacity}` : ""}` },
    { label: "Checked in", value: String(came) },
    ...(charges
      ? [
          { label: "Fees due", value: money(due, currency) },
          { label: "Collected", value: money(paid, currency) },
          { label: "Still owed", value: money(due - paid, currency) },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        icon="event"
        tone="cyan"
        eyebrow={event.kind}
        title={event.title}
        subtitle={[when, where].filter(Boolean).join(" · ")}
        actions={
          <>
            {registrations.length > 0 && <Link href={`/messages/new?audience=event:${id}`} className={btnGhost}>Message registrants</Link>}
            <Link href={edit} className={btnGhost}>Edit</Link>
          </>
        }
      />
      {(event.registration || registrations.length > 0) && (
        <dl className="-mt-2 mb-4 grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border border-stone-200 bg-white px-5 py-3 shadow-sm sm:grid-cols-5">
          {highlights.map((h) => (
            <div key={h.label}>
              <dt className="text-xs text-stone-500">{h.label}</dt>
              <dd className="mt-0.5 text-sm font-semibold tabular-nums text-stone-900">{h.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-3">
          <Card>
            <Section title="About">
              <Field label="When" editHref={edit}>{when}</Field>
              <Field label="Where" editHref={edit}>
                {event.room ? (
                  <Link href="/events/rooms" className="text-indigo-700 hover:underline">
                    {event.room}{event.room_capacity ? <span className="text-stone-500"> · seats {event.room_capacity}</span> : null}
                  </Link>
                ) : event.location}
              </Field>
              <Field label="Organiser" editHref={edit}>
                {event.contact_name}
                {event.contact_phone && (
                  <div><a href={`tel:${event.contact_phone}`} className="text-indigo-700 hover:underline">{event.contact_phone}</a></div>
                )}
              </Field>
              <Field label="Description" editHref={edit}>
                {event.description && <span className="whitespace-pre-wrap">{event.description}</span>}
              </Field>
              <Field label="Registration" editHref={edit}>
                {event.registration
                  ? [event.capacity ? `${event.capacity} places` : "No limit", event.fee > 0 ? `${money(event.fee, currency)} per person` : "Free"].join(" · ")
                  : "Not needed"}
              </Field>
            </Section>
          </Card>

          {qr && (
            <Card title="Registration link" icon="qr" tone="cyan">
              <div className="mx-auto h-36 w-36 rounded-md border border-stone-200 bg-white p-1.5 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
              <a href={publicUrl} target="_blank" className="mt-3 block break-all text-xs text-indigo-700 hover:underline">{publicUrl}</a>
              <p className="mt-2 text-xs text-stone-500">
                Share it or print the code so guests can register (and pay, when online payment is on). Members can also
                register from their portal.
              </p>
              <CopyButton text={publicUrl} className={`${btnGhost} mt-3 w-full`} label="Copy link" />
              {closed && <p className="mt-3 text-xs font-medium text-amber-700">{closed}</p>}
            </Card>
          )}
        </div>

        <div id="registrations" className="scroll-mt-20 space-y-4 lg:col-span-5">
          <Card title="Registrations" icon="members" tone="indigo" count={registrations.length}>
            {registrations.length === 0 ? (
              <p className="text-sm text-stone-500">No one has registered yet.</p>
            ) : (
              <ul className="-mt-1 divide-y divide-stone-100">
                {registrations.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      {r.member_id ? (
                        <Link href={`/members/${r.member_id}`} className="font-medium text-indigo-700 hover:underline">{r.full_name}</Link>
                      ) : (
                        <span className="font-medium">{r.full_name}</span>
                      )}
                      {r.people > 1 && <span className="text-stone-500"> + {r.people - 1}</span>}
                      <div className="text-xs text-stone-500">
                        {[r.phone, r.email, SOURCES[r.source]].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    {r.amount_due > 0 && (
                      <span className={`whitespace-nowrap text-xs tabular-nums ${stillOwed(r) > 0 ? "text-rose-700" : "text-emerald-700"}`}>
                        {stillOwed(r) > 0 ? `owes ${money(stillOwed(r), currency)}` : "paid"}
                      </span>
                    )}
                    {r.attended && (
                      <span title="Checked in" className="text-emerald-600">
                        <Icon name="check" className="h-4 w-4" />
                        <span className="sr-only">Checked in</span>
                      </span>
                    )}
                    <form action={removeRegistration.bind(null, id, r.id)}>
                      <ConfirmButton
                        message={`Remove ${r.full_name}'s registration?${r.amount_paid > 0 ? ` They have paid ${money(r.amount_paid, currency)}.` : ""}`}
                        className="text-stone-400 hover:text-rose-700"
                      >
                        <span className="sr-only">Remove {r.full_name}</span>
                        <Icon name="close" className="h-4 w-4" />
                      </ConfirmButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {registrations.length > 0 && (
            <Card title="Check-in" icon="check" tone="emerald">
              <form action={saveEventAttendance.bind(null, id)} className="space-y-3">
                <div className="max-h-80 space-y-1 overflow-y-auto rounded-md border border-stone-200 p-2">
                  {registrations.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-stone-50">
                      <input type="checkbox" name="present" value={r.id} defaultChecked={r.attended} className="h-4 w-4 accent-indigo-700" />
                      {r.full_name}
                      {r.people > 1 && <span className="text-stone-500">+ {r.people - 1}</span>}
                    </label>
                  ))}
                </div>
                <button className={btn}>Save attendance</button>
              </form>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Card title="Add someone" icon="signup" tone="emerald">
            <form action={addRegistration.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={label}>Member</label>
                <select name="member_id" defaultValue="" className={input}>
                  <option value="">A guest (not a member)…</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                </select>
              </div>
              <details className="sm:col-span-2">
                <summary className="cursor-pointer text-sm font-medium text-stone-700">Guest details</summary>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className={label}>Name</label>
                    <input name="full_name" className={input} />
                  </div>
                  <div>
                    <label className={label}>Phone</label>
                    <input name="phone" type="tel" className={input} />
                  </div>
                  <div>
                    <label className={label}>Email</label>
                    <input name="email" type="email" className={input} />
                  </div>
                </div>
              </details>
              <div>
                <label className={label}>People</label>
                <input name="people" type="number" min="1" max="50" defaultValue="1" className={input} />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input type="checkbox" name="walk_in" defaultChecked={event.starts_on <= today()} className="h-4 w-4 accent-indigo-700" />
                Here now (check in)
              </label>
              <div className="sm:col-span-2">
                <button className={btn}>Add</button>
              </div>
            </form>
          </Card>

          {charges && (
            <div id="payments" className="scroll-mt-20">
              <Card title="Record a payment" icon="payments" tone="emerald">
                {owing.length === 0 ? (
                  <p className="text-sm text-stone-500">Everyone registered has paid.</p>
                ) : (
                  <form action={recordEventPayment.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className={label}>Who paid</label>
                      <select name="registration_id" required defaultValue="" className={input}>
                        <option value="" disabled>Choose…</option>
                        {owing.map((r) => <option key={r.id} value={r.id}>{r.full_name} (owes {money(stillOwed(r), currency)})</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={label}>Amount</label>
                      <input name="amount" type="number" min="0.01" step="0.01" required className={input} />
                    </div>
                    <div>
                      <label className={label}>Received on</label>
                      <input name="paid_on" type="date" max={today()} defaultValue={today()} className={input} />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={label}>Method</label>
                      <input name="method" className={input} placeholder="Cash, bank transfer, mobile money…" list="event-payment-methods" />
                      <datalist id="event-payment-methods">
                        {["Cash", "Bank transfer", "Mobile money", "Cheque"].map((m) => <option key={m} value={m} />)}
                      </datalist>
                    </div>
                    <div className="sm:col-span-2">
                      <button className={btn}>Record payment</button>
                    </div>
                  </form>
                )}
              </Card>
            </div>
          )}

          <Card title="Volunteers serving" icon="volunteer" tone="rose" count={serving.length}>
            {serving.length === 0 ? (
              <p className="text-sm text-stone-500">
                No one is on the rota for this event. Schedule volunteers from a{" "}
                <Link href="/volunteers" className="text-indigo-700 hover:underline">ministry team</Link> and pick this event.
              </p>
            ) : (
              <Rota shifts={serving} back={`/events/${id}`} />
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
