import { notFound, redirect } from "next/navigation";
import { sql, type Announcement, type Bereavement, type ChurchEvent, type Payment } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { addDays, addMonths, currentPeriod, dateLabel, dateRange, dayOf, money, periodLabel, shortDate, timeRange, today } from "@/lib/format";
import { registrationClosed, stillOwed } from "@/lib/events";
import { rota } from "@/lib/volunteers";
import { unpaidMonths } from "@/lib/dues";
import { getPortalMember, memberByToken } from "@/lib/portal";
import { getStripe, recordCheckout, stripeCurrency } from "@/lib/stripe";
import {
  createPin,
  lockPortal,
  removeMyPhoto,
  reportBereavement,
  cancelWelfareRequest,
  cancelMyRegistration,
  payMyRegistration,
  registerMeForEvent,
  requestWelfareEnrolment,
  startCheckout,
  unlockPortal,
  updateMyDetails,
  uploadMyPhoto,
} from "@/app/actions/portal";
import { photoUrl } from "@/lib/photos";
import { ConfirmButton } from "@/components/confirm-button";
import { PhotoUpload } from "@/components/photo-upload";
import { MonthGrid } from "@/components/month-grid";
import { Avatar, btn, Card, CaseStatusBadge, Empty, Flash, input, label, Stat, Table, td, th } from "@/components/ui";

export default async function PortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ checkout?: string; saved?: string; error?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const found = await memberByToken(token);
  if (!found) notFound();
  const { churchName, currency, relationships, defaultDues } = await getSettings();
  const member = await getPortalMember(token);

  if (!member) {
    const pinInput = `${input} text-center text-lg tracking-[0.5em]`;
    return (
      <main className="flex min-h-screen items-center justify-center p-4">
        {found.pin_hash ? (
          <form action={unlockPortal.bind(null, token)} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{churchName}</div>
              <h1 className="mt-1 text-xl font-bold">Welcome, {found.full_name.split(" ")[0]}</h1>
              <p className="mt-1 text-sm text-stone-500">Enter your PIN to open your member page.</p>
            </div>
            <Flash error={sp.error} />
            <div>
              <label className={label}>PIN</label>
              <input name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required autoFocus autoComplete="current-password" className={pinInput} />
            </div>
            <button className={`${btn} w-full`}>Open</button>
            <p className="text-center text-xs text-stone-500">Forgot your PIN? Ask the welfare admin to reset it.</p>
          </form>
        ) : (
          <form action={createPin.bind(null, token)} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{churchName}</div>
              <h1 className="mt-1 text-xl font-bold">Welcome, {found.full_name.split(" ")[0]}</h1>
              <p className="mt-1 text-sm text-stone-500">
                Create a PIN to open your member page. You&apos;ll need the setup code from the welfare admin&apos;s message.
              </p>
            </div>
            <Flash error={sp.error} />
            <div>
              <label className={label}>Setup code</label>
              <input name="code" required autoFocus autoComplete="one-time-code" autoCapitalize="characters" placeholder="e.g. K7P-2QX" className={`${input} text-center text-lg uppercase tracking-widest placeholder:normal-case`} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label}>New PIN (4–6 digits)</label>
                <input name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required autoComplete="new-password" className={pinInput} />
              </div>
              <div>
                <label className={label}>Repeat PIN</label>
                <input name="pin2" type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required autoComplete="new-password" className={pinInput} />
              </div>
            </div>
            <button className={`${btn} w-full`}>Create PIN</button>
          </form>
        )}
      </main>
    );
  }

  // Coming back from Stripe Checkout: record the payment now rather than waiting for the webhook.
  const stripe = getStripe();
  if (sp.checkout && stripe) {
    let message = "Your payment is being processed. It will show here once it clears.";
    try {
      const session = await stripe.checkout.sessions.retrieve(sp.checkout);
      if (session.metadata?.member_id === String(member.id) && session.payment_status === "paid") {
        await recordCheckout(session);
        message = "Payment received. Thank you!";
      }
    } catch {
      message = "We couldn't confirm that payment. If you were charged, it will appear here shortly.";
    }
    redirect(`/m/${token}?saved=${encodeURIComponent(message)}`);
  }

  const now = currentPeriod();
  const year = Number(now.slice(0, 4));
  const day = today();
  const [payments, cases, photo, [group], family, announcements, events, serving] = await Promise.all([
    sql<Payment[]>`SELECT * FROM payments WHERE member_id = ${member.id} ORDER BY period DESC, id DESC`,
    sql<Bereavement[]>`SELECT * FROM bereavements WHERE member_id = ${member.id} ORDER BY created_at DESC`,
    photoUrl(member),
    sql<{ name: string; meeting_day: string | null; meeting_time: string | null; location: string | null; leader: string | null; leader_phone: string | null }[]>`
      SELECT g.name, g.meeting_day, g.meeting_time, g.location, l.full_name AS leader, l.phone AS leader_phone
      FROM cell_groups g LEFT JOIN members l ON l.id = g.leader_id WHERE g.id = ${member.cell_group_id ?? 0}`,
    sql<{ full_name: string; family_role: string | null }[]>`
      SELECT full_name, family_role FROM members
      WHERE household_id = ${member.household_id ?? 0} AND id != ${member.id} ORDER BY lower(full_name)`,
    sql<Announcement[]>`
      SELECT * FROM announcements WHERE publish_on <= ${day} AND (expires_on IS NULL OR expires_on >= ${day})
      ORDER BY publish_on DESC, id DESC`,
    // Events open for registration, and any the member is registered for, in the next three months.
    sql<(ChurchEvent & { room: string | null; registered: number; my_id: number | null; my_people: number | null; my_due: number | null; my_paid: number | null })[]>`
      SELECT e.*, f.name AS room,
        COALESCE((SELECT SUM(people) FROM event_registrations r WHERE r.event_id = e.id), 0)::int AS registered,
        mine.id AS my_id, mine.people AS my_people, mine.amount_due AS my_due, mine.amount_paid AS my_paid
      FROM events e
      LEFT JOIN facilities f ON f.id = e.facility_id
      LEFT JOIN event_registrations mine ON mine.event_id = e.id AND mine.member_id = ${member.id}
      WHERE e.ends_on >= ${day} AND e.starts_on <= ${addDays(day, 90)} AND (e.registration OR mine.id IS NOT NULL)
      ORDER BY e.starts_on, e.start_time NULLS FIRST`,
    rota(sql`s.member_id = ${member.id} AND s.serves_on >= ${day} AND s.status = 'scheduled'`),
  ]);
  const byPeriod = new Map<string, number>();
  for (const p of payments) byPeriod.set(p.period, (byPeriod.get(p.period) ?? 0) + p.amount);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  const owed = unpaidMonths(member, byPeriod, now);
  const arrears = owed.reduce((s, m) => s + m.short, 0);

  const payable = unpaidMonths(member, byPeriod, addMonths(now, 12)).slice(0, 12);
  const canPayOnline = stripe !== null && (await stripeCurrency()) !== null;
  const choices = payable.map((m, i) => {
    const total = payable.slice(0, i + 1).reduce((s, x) => s + x.short, 0);
    const range = i === 0 ? periodLabel(m.period) : `${periodLabel(payable[0].period)} – ${periodLabel(m.period)}`;
    return { n: i + 1, text: `${i + 1} month${i ? "s" : ""} · ${money(total, currency)} (${range})` };
  });

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex flex-col items-center gap-1">
            <Avatar name={member.full_name} src={photo} size="xl" />
            <PhotoUpload
              action={uploadMyPhoto.bind(null, token)}
              label={photo ? "Change photo" : "Add photo"}
              className="text-xs font-medium text-indigo-700 hover:underline disabled:text-stone-400"
            />
            {photo && (
              <form action={removeMyPhoto.bind(null, token)}>
                <ConfirmButton message="Remove your photo?" className="text-xs text-stone-500 hover:text-rose-700">Remove</ConfirmButton>
              </form>
            )}
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{churchName}</div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{member.full_name}</h1>
            <p className="mt-1 text-sm text-stone-500">
              {member.member_no && <>Member #{member.member_no}</>}
              {member.member_no && member.in_welfare && " · "}
              {member.in_welfare && <>{money(member.monthly_dues, currency)} / month</>}
            </p>
          </div>
        </div>
        <form action={lockPortal.bind(null, token)}>
          <button className="text-sm text-stone-500 underline hover:text-stone-800">Sign out</button>
        </form>
      </div>
      <Flash error={sp.error} saved={sp.saved} />

      {announcements.length > 0 && (
        <div className="mb-6 space-y-3">
          {announcements.map((a) => (
            <section key={a.id} className="rounded-lg border border-indigo-200 bg-indigo-50 px-5 py-4">
              <h2 className="font-semibold text-indigo-950">{a.title}</h2>
              <p className="mt-1 whitespace-pre-wrap text-sm text-indigo-900">{a.body}</p>
            </section>
          ))}
        </div>
      )}

      {!member.in_welfare && (
        <div id="welfare" className="scroll-mt-4">
          <Card title="Join the welfare scheme">
            {member.welfare_requested_at ? (
              <div className="space-y-3 text-sm">
                <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                  Your request to join was sent on {dateLabel(dayOf(member.welfare_requested_at))} and is waiting for the
                  welfare committee. They will contact you once it is approved.
                </p>
                <form action={cancelWelfareRequest.bind(null, token)}>
                  <ConfirmButton message="Withdraw your request to join the welfare scheme?" className="text-sm text-stone-500 underline hover:text-stone-800">
                    Withdraw my request
                  </ConfirmButton>
                </form>
              </div>
            ) : (
              <form action={requestWelfareEnrolment.bind(null, token)} className="space-y-3 text-sm">
                <p className="text-stone-700">
                  Would you like to join the church welfare scheme? Members give a monthly contribution
                  {defaultDues > 0 && <> of <span className="font-semibold">{money(defaultDues, currency)}</span></>}, and the
                  fund supports members and their families when a loved one dies.
                </p>
                <p className="text-stone-500">
                  The welfare committee will review your request. Once approved, contributions start from that month and you
                  can pay here.
                </p>
                <button className={btn}>Yes, I want to join</button>
              </form>
            )}
          </Card>
        </div>
      )}

      {member.in_welfare && (
      <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat
          label="Outstanding"
          value={money(arrears, currency)}
          tone={arrears > 0 ? "bad" : "good"}
          hint={member.status !== "active" ? "Your membership is not active" : owed.length === 0 ? "You're up to date" : `${owed.length} month(s) not fully paid`}
        />
        <Stat label="Total contributed" value={money(totalPaid, currency)} />
      </div>

      <div className="mt-6">
        <Card title="Pay contribution">
          {payable.length === 0 ? (
            <p className="text-sm text-stone-500">There is nothing to pay right now.</p>
          ) : !canPayOnline ? (
            <p className="text-sm text-stone-500">Online payment isn&apos;t available yet. Please pay the welfare treasurer.</p>
          ) : (
            <form action={startCheckout.bind(null, token)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className={label}>How many months?</label>
                <select name="months" defaultValue={Math.max(1, Math.min(12, owed.length))} className={input}>
                  {choices.map((c) => (
                    <option key={c.n} value={c.n}>{c.text}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-stone-500">Oldest unpaid months are paid first. You&apos;ll pay by card on a secure Stripe page.</p>
              </div>
              <button className={btn}>Pay now</button>
            </form>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card title={`${year}`}>
          <MonthGrid member={member} byPeriod={byPeriod} year={year} className="grid grid-cols-4 gap-2 sm:grid-cols-6" />
        </Card>
      </div>

      <div className="mt-6" id="bereavements">
        <Card title="Bereavement">
          {cases.length > 0 && (
            <ul className="-mt-1 mb-5 divide-y divide-stone-100">
              {cases.map((c) => (
                <li key={c.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      {c.deceased_name} <span className="font-normal text-stone-500">({c.relationship})</span>
                    </span>
                    <CaseStatusBadge status={c.status} />
                  </div>
                  <div className="mt-1 text-xs text-stone-500">
                    Died {dateLabel(c.date_of_death)}
                    {c.status === "paid" && c.paid_on && (
                      <> · Support of {money(c.paid_amount ?? 0, currency)} paid on {dateLabel(c.paid_on)}</>
                    )}
                    {c.status === "rejected" && c.reject_reason && <> · {c.reject_reason}</>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form action={reportBereavement.bind(null, token)} className="grid gap-3 sm:grid-cols-2">
            <p className="text-sm text-stone-600 sm:col-span-2">
              Has someone close to you died? Let the welfare committee know here. An admin will review it and contact you.
            </p>
            <div className="sm:col-span-2">
              <label className={label}>Name of the person who died *</label>
              <input name="deceased_name" required className={input} />
            </div>
            <div>
              <label className={label}>Relationship to you *</label>
              <input name="relationship" required list="portal-relationships" className={input} placeholder="Pick or type…" />
              <datalist id="portal-relationships">
                {relationships
                  .filter((r) => !r.toLowerCase().startsWith("self"))
                  .map((r) => <option key={r} value={r} />)}
              </datalist>
            </div>
            <div>
              <label className={label}>Date of death *</label>
              <input name="date_of_death" type="date" required max={today()} defaultValue={today()} className={input} />
            </div>
            <div className="sm:col-span-2">
              <label className={label}>Funeral details</label>
              <textarea name="notes" rows={2} className={input} placeholder="Funeral date and place, contact person, anything the committee should know" />
            </div>
            <div className="sm:col-span-2">
              <button className={btn}>Report bereavement</button>
            </div>
          </form>
        </Card>
      </div>
      </>
      )}

      {(events.length > 0 || serving.length > 0) && (
        <div className="mt-6 scroll-mt-4 space-y-6" id="events">
          {events.length > 0 && (
            <Card title="Events">
              <ul className="-my-2 divide-y divide-stone-100">
                {events.map((e) => {
                  const closed = registrationClosed(e, e.registered);
                  const due = e.my_id ? stillOwed({ amount_due: e.my_due ?? 0, amount_paid: e.my_paid ?? 0 }) : 0;
                  return (
                    <li key={e.id} className="py-3 text-sm">
                      <div className="font-medium">{e.title}</div>
                      <div className="text-xs text-stone-500">
                        {[dateRange(e.starts_on, e.ends_on), timeRange(e.start_time, e.end_time), e.room ?? e.location].filter(Boolean).join(" · ")}
                        {e.fee > 0 && ` · ${money(e.fee, currency)} per person`}
                      </div>
                      {e.description && <p className="mt-1 whitespace-pre-wrap text-stone-600">{e.description}</p>}
                      <div className="mt-2">
                        {e.my_id ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-medium text-emerald-700">
                              You&apos;re registered{e.my_people && e.my_people > 1 ? ` (${e.my_people} people)` : ""}
                            </span>
                            {due > 0 && (
                              canPayOnline ? (
                                <form action={payMyRegistration.bind(null, token, e.my_id)}>
                                  <button className={btn}>Pay {money(due, currency)}</button>
                                </form>
                              ) : (
                                <span className="text-stone-600">{money(due, currency)} to pay at the church office</span>
                              )
                            )}
                            {!e.my_paid && (
                              <form action={cancelMyRegistration.bind(null, token, e.my_id)}>
                                <ConfirmButton message={`Cancel your registration for ${e.title}?`} className="text-sm text-stone-500 underline hover:text-stone-800">
                                  Cancel
                                </ConfirmButton>
                              </form>
                            )}
                          </div>
                        ) : closed ? (
                          <span className="text-stone-500">{closed}</span>
                        ) : (
                          <form action={registerMeForEvent.bind(null, token, e.id)} className="flex flex-wrap items-center gap-2">
                            <select name="people" defaultValue="1" aria-label="How many people" className={`${input} w-auto py-1.5`}>
                              {Array.from({ length: 8 }, (_, i) => (
                                <option key={i + 1} value={i + 1}>{i === 0 ? "Just me" : `Me + ${i}`}</option>
                              ))}
                            </select>
                            <button className={btn}>{e.fee > 0 && canPayOnline ? "Register and pay" : "Register"}</button>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          {serving.length > 0 && (
            <Card title="When I'm serving">
              <ul className="-my-1 divide-y divide-stone-100 text-sm">
                {serving.map((s) => (
                  <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-medium">{s.serves_on === day ? "Today" : shortDate(s.serves_on)}{s.start_time && `, ${s.start_time}`}</span>
                    <span className="text-stone-600">
                      {s.team}{s.position && ` · ${s.position}`}{s.event_title && ` · ${s.event_title}`}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-stone-500">Can&apos;t make it? Please let your team leader know as soon as you can.</p>
            </Card>
          )}
        </div>
      )}

      <div className="mt-6 scroll-mt-4" id="details">
        <Card title="My church details">
          <dl className="mb-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-stone-500">Home cell group</dt>
              <dd className="mt-0.5">
                {group ? (
                  <>
                    <span className="font-medium">{group.name}</span>
                    {(group.meeting_day || group.location) && (
                      <div className="text-stone-600">
                        {[group.meeting_day && `${group.meeting_day}s${group.meeting_time ? ` at ${group.meeting_time}` : ""}`, group.location]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                    {group.leader && (
                      <div className="text-stone-600">
                        Leader: {group.leader}
                        {group.leader_phone && <> · <a href={`tel:${group.leader_phone}`} className="text-indigo-700 hover:underline">{group.leader_phone}</a></>}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-stone-500">Not in a cell group yet. Ask the church office to join one.</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500">Family</dt>
              <dd className="mt-0.5">
                {family.length === 0 ? (
                  <span className="text-stone-500">No family members linked.</span>
                ) : (
                  family.map((f) => (
                    <div key={f.full_name}>
                      {f.full_name}
                      {f.family_role && <span className="text-stone-500"> ({f.family_role})</span>}
                    </div>
                  ))
                )}
              </dd>
            </div>
          </dl>
          <form action={updateMyDetails.bind(null, token)} className="grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-2">
            <p className="text-sm text-stone-600 sm:col-span-2">Keep your contact details up to date so the church can reach you.</p>
            <div>
              <label className={label}>Phone</label>
              <input name="phone" type="tel" defaultValue={member.phone ?? ""} className={input} />
            </div>
            <div>
              <label className={label}>Email</label>
              <input name="email" type="email" defaultValue={member.email ?? ""} className={input} />
            </div>
            <div className="sm:col-span-2">
              <label className={label}>Address</label>
              <input name="address" defaultValue={member.address ?? ""} className={input} />
            </div>
            <div>
              <label className={label}>Date of birth</label>
              <input name="date_of_birth" type="date" max={today()} defaultValue={member.date_of_birth ?? ""} className={input} />
            </div>
            <div>
              <label className={label}>Occupation</label>
              <input name="occupation" defaultValue={member.occupation ?? ""} className={input} />
            </div>
            <div>
              <label className={label}>Emergency contact</label>
              <input name="emergency_name" defaultValue={member.emergency_name ?? ""} className={input} placeholder="Name and relationship" />
            </div>
            <div>
              <label className={label}>Emergency contact phone</label>
              <input name="emergency_phone" type="tel" defaultValue={member.emergency_phone ?? ""} className={input} />
            </div>
            <div className="sm:col-span-2">
              <button className={btn}>Save my details</button>
            </div>
          </form>
        </Card>
      </div>

      {(member.in_welfare || payments.length > 0) && (
      <div className="mt-6">
        <Card title="Payment history">
          {payments.length === 0 ? (
            <Empty>No payments yet.</Empty>
          ) : (
            <Table
              head={
                <tr>
                  <th className={th}>Month</th>
                  <th className={th}>Received</th>
                  <th className={`${th} text-right`}>Amount</th>
                </tr>
              }
            >
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className={td}>{periodLabel(p.period)}</td>
                  <td className={td}>
                    {dateLabel(p.paid_on)}
                    {p.method && <div className="text-xs text-stone-500">{p.method}</div>}
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{money(p.amount, currency)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
      )}
    </main>
  );
}
