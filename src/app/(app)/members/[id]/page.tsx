import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type Bereavement, type Member, type Payment, type Volunteer } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { currentPeriod, dateLabel, dateRange, money, periodLabel, today, yearsSince } from "@/lib/format";
import { rota } from "@/lib/volunteers";
import { registerVolunteer, removeVolunteer, updateVolunteer } from "@/app/actions/volunteers";
import { Rota } from "@/components/rota";
import { unpaidMonths } from "@/lib/dues";
import { baseUrl, inviteMessage, isLocked, qrSvg, shareLinks } from "@/lib/portal";
import { deletePayment } from "@/app/actions/payments";
import {
  addFamilyMember,
  removeFromFamily,
  removeMemberPhoto,
  reissuePortalQr,
  resetMemberPin,
  setFamilyRole,
  uploadMemberPhoto,
} from "@/app/actions/members";
import { FAMILY_ROLES } from "@/lib/church";
import { photoPath, photoUrl } from "@/lib/photos";
import { PhotoUpload } from "@/components/photo-upload";
import { ConfirmButton } from "@/components/confirm-button";
import { PaymentForm } from "@/components/payment-form";
import { MonthGrid } from "@/components/month-grid";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icons";
import { Avatar, btn, btnGhost, Card, CaseStatusBadge, Field, Flash, input, label, PageHeader, Section, StatusBadge } from "@/components/ui";

type Relative = Pick<Member, "id" | "full_name" | "family_role" | "date_of_birth" | "portal_token"> & { photo_v: number | null };

export default async function MemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ year?: string; saved?: string; error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const [[member], payments, cases, [{ v: supportTotal }], { currency }] = await Promise.all([
    sql<Member[]>`SELECT * FROM members WHERE id = ${id}`,
    sql<Payment[]>`SELECT * FROM payments WHERE member_id = ${id} ORDER BY period DESC, id DESC`,
    sql<(Bereavement & { total: number })[]>`
      SELECT b.*, COALESCE((SELECT SUM(amount) FROM expenses e WHERE e.bereavement_id = b.id), 0) AS total
      FROM bereavements b WHERE b.member_id = ${id} ORDER BY date_of_death DESC`,
    sql<{ v: number }[]>`SELECT COALESCE(SUM(amount), 0) AS v FROM expenses WHERE member_id = ${id}`,
    getSettings(),
  ]);
  if (!member) notFound();
  const day = today();
  const [[group], family, others, [volunteer], teams, serving, [served], events] = await Promise.all([
    sql<{ id: number; name: string; meeting_day: string | null }[]>`
      SELECT id, name, meeting_day FROM cell_groups WHERE id = ${member.cell_group_id ?? 0}`,
    sql<Relative[]>`
      SELECT m.id, m.full_name, m.family_role, m.date_of_birth, m.portal_token,
        (SELECT extract(epoch FROM updated_at)::int FROM member_photos ph WHERE ph.member_id = m.id) AS photo_v
      FROM members m WHERE m.household_id = ${member.household_id ?? 0} AND m.id != ${id}
      ORDER BY array_position(${FAMILY_ROLES}::text[], m.family_role), m.date_of_birth NULLS LAST, lower(m.full_name)`,
    sql<{ id: number; full_name: string; member_no: string | null }[]>`
      SELECT id, full_name, member_no FROM members
      WHERE id != ${id} AND household_id IS DISTINCT FROM ${member.household_id ?? -1}
      ORDER BY lower(full_name)`,
    sql<Volunteer[]>`SELECT * FROM volunteers WHERE member_id = ${id}`,
    sql<{ id: number; name: string; position: string | null }[]>`
      SELECT t.id, t.name, tm.position FROM team_members tm JOIN ministry_teams t ON t.id = tm.team_id
      WHERE tm.member_id = ${id} ORDER BY lower(t.name)`,
    rota(sql`s.member_id = ${id} AND s.serves_on >= ${day}`),
    sql<{ served: number; absent: number; last: string | null }[]>`
      SELECT COUNT(*) FILTER (WHERE status = 'served')::int AS served, COUNT(*) FILTER (WHERE status = 'absent')::int AS absent,
        max(serves_on) FILTER (WHERE status = 'served') AS last
      FROM volunteer_shifts WHERE member_id = ${id}`,
    sql<{ id: number; event_id: number; title: string; starts_on: string; ends_on: string; people: number; attended: boolean }[]>`
      SELECT r.id, e.id AS event_id, e.title, e.starts_on, e.ends_on, r.people, r.attended
      FROM event_registrations r JOIN events e ON e.id = r.event_id
      WHERE r.member_id = ${id} ORDER BY e.starts_on DESC LIMIT 10`,
  ]);
  const now = currentPeriod();
  const year = Number(sp.year) || Number(now.slice(0, 4));

  const byPeriod = new Map<string, number>();
  for (const p of payments) byPeriod.set(p.period, (byPeriod.get(p.period) ?? 0) + p.amount);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  // Months owed: from the month they joined up to this month, while active.
  const owed = unpaidMonths(member, byPeriod, now);
  const arrears = owed.reduce((s, m) => s + m.short, 0);

  const back = `/members/${id}`;
  const edit = `/members/${id}/edit`;
  const portalUrl = `${await baseUrl()}/m/${member.portal_token}`;
  const qr = await qrSvg(portalUrl);
  const invite = await inviteMessage(member, portalUrl);
  const share = await shareLinks(member.phone, invite);
  const pinLocked = isLocked(member);
  const photo = await photoUrl(member);

  const highlights = [
    { label: "Status", value: <StatusBadge status={member.status} /> },
    { label: "Member no.", value: member.member_no ?? "—" },
    {
      label: "Home cell",
      value: group ? <Link href={`/groups/${group.id}`} className="text-indigo-700 hover:underline">{group.name}</Link> : "—",
    },
  ];
  const welfareHighlights = [
    { label: "Monthly", value: money(member.monthly_dues, currency) },
    { label: "Total contributed", value: money(totalPaid, currency) },
    {
      label: "Outstanding",
      value: (
        <span className={arrears > 0 ? "text-rose-700" : "text-emerald-700"}>
          {money(arrears, currency)}
          <span className="ml-1 text-xs font-normal text-stone-500">
            {member.status !== "active" ? "(not tracked)" : owed.length ? `(${owed.length} mo.)` : "(up to date)"}
          </span>
        </span>
      ),
    },
  ];
  if (member.in_welfare) highlights.push(...welfareHighlights);
  else highlights.push({ label: "Welfare scheme", value: <span className="text-stone-500">Not a member</span> });

  return (
    <>
      <PageHeader
        eyebrow="Member"
        title={member.full_name}
        media={<Avatar name={member.full_name} src={photo} size="md" />}
        actions={
          <>
            {member.in_welfare && <Link href={`/bereavements/new?member=${id}`} className={btnGhost}>Record bereavement</Link>}
            {member.status !== "deceased" && (member.phone || member.email) && (
              <Link href={`/messages/new?audience=member:${id}&channel=${member.phone ? "sms" : "email"}`} className={btnGhost}>Send message</Link>
            )}
            <Link href={edit} className={btnGhost}>Edit</Link>
          </>
        }
      />
      <dl className="-mt-2 mb-4 grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border border-stone-200 bg-white px-5 py-3 shadow-sm sm:grid-cols-3 lg:grid-cols-6">
        {highlights.map((h) => (
          <div key={h.label}>
            <dt className="text-xs text-stone-500">{h.label}</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-stone-900">{h.value}</dd>
          </div>
        ))}
      </dl>
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        {/* Details */}
        <div className="lg:col-span-3">
          <Card>
            <div className="mb-4 flex items-center gap-4">
              <Avatar name={member.full_name} src={photo} size="lg" />
              <div className="flex flex-col items-start gap-1 text-sm">
                <PhotoUpload
                  action={uploadMemberPhoto.bind(null, id)}
                  label={photo ? "Change photo" : "Upload photo"}
                  className="font-medium text-indigo-700 hover:underline disabled:text-stone-400"
                />
                {photo && (
                  <form action={removeMemberPhoto.bind(null, id)}>
                    <ConfirmButton message="Remove this member's photo?">Remove photo</ConfirmButton>
                  </form>
                )}
              </div>
            </div>
            <Section title="About">
              <Field label="Full name" editHref={edit}>{member.full_name}</Field>
              <Field label="Member number" editHref={edit}>{member.member_no}</Field>
              <Field label="Gender" editHref={edit}>{member.gender}</Field>
              <Field label="Date of birth" editHref={edit}>
                {member.date_of_birth && (
                  <>
                    {dateLabel(member.date_of_birth)}
                    {member.status !== "deceased" && <span className="text-stone-500"> · age {yearsSince(member.date_of_birth)}</span>}
                  </>
                )}
              </Field>
              <Field label="Marital status" editHref={edit}>{member.marital_status}</Field>
              {member.wedding_date && <Field label="Wedding date" editHref={edit}>{dateLabel(member.wedding_date)}</Field>}
              <Field label="Occupation" editHref={edit}>{member.occupation}</Field>
              <Field label="Status" editHref={edit}><span className="capitalize">{member.status}</span></Field>
            </Section>
            <Section title="Church">
              <Field label="Home cell group" editHref={edit}>
                {group && (
                  <Link href={`/groups/${group.id}`} className="text-indigo-700 hover:underline">
                    {group.name}{group.meeting_day && <span className="text-stone-500"> · {group.meeting_day}s</span>}
                  </Link>
                )}
              </Field>
              <Field label="Ministries and tags" editHref={edit}>
                {member.tags.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {member.tags.map((t) => (
                      <Link key={t} href={`/members?status=all&tag=${encodeURIComponent(t)}`} className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100">
                        {t}
                      </Link>
                    ))}
                  </span>
                )}
              </Field>
              <Field label="Church membership date" editHref={edit}>{member.membership_date && dateLabel(member.membership_date)}</Field>
              <Field label="Baptism date" editHref={edit}>{member.baptism_date && dateLabel(member.baptism_date)}</Field>
              {member.previous_church && <Field label="Previous church" editHref={edit}>{member.previous_church}</Field>}
            </Section>
            <Section title="Welfare">
              <Field label="Welfare scheme" editHref={edit}>{member.in_welfare ? "Member" : "Not a member"}</Field>
              <Field label="Date joined" editHref={edit}>{dateLabel(member.join_date)}</Field>
              {member.in_welfare && (
                <Field label="Monthly contribution" editHref={edit}>{money(member.monthly_dues, currency)}</Field>
              )}
            </Section>
            <Section title="Get in Touch">
              <Field label="Phone" editHref={edit}>
                {member.phone && <a href={`tel:${member.phone}`} className="text-indigo-700 hover:underline">{member.phone}</a>}
              </Field>
              <Field label="Email" editHref={edit}>
                {member.email && <a href={`mailto:${member.email}`} className="text-indigo-700 hover:underline">{member.email}</a>}
              </Field>
              <Field label="Address" editHref={edit}>{member.address}</Field>
              <Field label="Emergency contact" editHref={edit}>
                {member.emergency_name}
                {member.emergency_phone && (
                  <>
                    {member.emergency_name && " · "}
                    <a href={`tel:${member.emergency_phone}`} className="text-indigo-700 hover:underline">{member.emergency_phone}</a>
                  </>
                )}
              </Field>
            </Section>
            <Section title="Notes" open={!!member.notes}>
              <Field label="Notes" editHref={edit}>
                {member.notes && <span className="whitespace-pre-wrap">{member.notes}</span>}
              </Field>
            </Section>
          </Card>
        </div>

        {/* Activity */}
        <div className="space-y-4 lg:col-span-5">
          {!member.in_welfare && (
            <Card title="Welfare scheme" icon="payments" tone="slate">
              {member.welfare_requested_at && (
                <Link href="/members/signups" className="mb-3 block rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 hover:bg-emerald-100">
                  <span className="font-semibold">Asked to join from the member portal.</span> Review the request →
                </Link>
              )}
              <p className="text-sm text-stone-600">
                {member.full_name} is on the church register but not in the welfare scheme, so no contributions are expected
                and bereavement support isn&apos;t recorded for them.
              </p>
              <Link href={edit} className={`${btnGhost} mt-3`}>Enrol in the welfare scheme</Link>
            </Card>
          )}

          {member.in_welfare && (
          <Card title="Record a payment" icon="payments" tone="emerald">
            {member.status === "deceased" ? (
              <p className="text-sm text-stone-500">This member is marked as deceased.</p>
            ) : (
              <PaymentForm member={member} back={back} done={back} />
            )}
          </Card>
          )}

          {member.in_welfare && (
          <Card
            title={`Payments in ${year}`}
            icon="calendar"
            tone="sky"
            actions={
              <div className="flex gap-3 text-sm">
                <Link href={`?year=${year - 1}`} className="text-indigo-700 hover:underline">← {year - 1}</Link>
                <Link href={`?year=${year + 1}`} className="text-indigo-700 hover:underline">{year + 1} →</Link>
              </div>
            }
          >
            <MonthGrid member={member} byPeriod={byPeriod} year={year} className="grid grid-cols-4 gap-2 sm:grid-cols-6" />
          </Card>
          )}

          {(member.in_welfare || payments.length > 0) && (
          <Card title="Payment history" icon="payments" tone="emerald" count={payments.length}>
            {payments.length === 0 ? (
              <p className="py-4 text-center text-sm text-stone-500">No payments recorded yet.</p>
            ) : (
              <ol className="relative ml-3 border-l border-stone-200">
                {payments.map((p) => (
                  <li key={p.id} className="relative pb-4 pl-6 last:pb-0">
                    <span className="absolute -left-3 top-0 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white ring-4 ring-white">
                      <Icon name="payments" className="h-3.5 w-3.5" />
                    </span>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-stone-900">Payment for {periodLabel(p.period)}</div>
                        <div className="text-xs text-stone-500">
                          Received {dateLabel(p.paid_on)}
                          {p.method && ` · ${p.method}`}
                          {p.reference && ` · Ref ${p.reference}`}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-semibold tabular-nums">{money(p.amount, currency)}</div>
                        <form action={deletePayment.bind(null, p.id)}>
                          <ConfirmButton message={`Delete the ${periodLabel(p.period)} payment of ${money(p.amount, currency)}?`}>
                            Delete
                          </ConfirmButton>
                        </form>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          )}
        </div>

        {/* Related */}
        <div className="space-y-4 lg:col-span-4">
          <div id="family" className="scroll-mt-20">
            <Card title="Family" icon="members" tone="amber" count={family.length + (member.household_id ? 1 : 0) || undefined}>
              {family.length > 0 && (
                <ul className="-mt-1 mb-4 divide-y divide-stone-100">
                  {[
                    { ...member, me: true, src: photo },
                    ...family.map((f) => ({ ...f, me: false, src: f.photo_v ? photoPath(f.portal_token, f.photo_v) : null })),
                  ].map((f) => (
                    <li key={f.id} className="flex items-center gap-3 py-2">
                      <Avatar name={f.full_name} src={f.src} size="sm" />
                      <div className="min-w-0 flex-1">
                        {f.me ? (
                          <span className="text-sm font-medium">{f.full_name} <span className="font-normal text-stone-500">(this member)</span></span>
                        ) : (
                          <Link href={`/members/${f.id}`} className="text-sm font-medium text-indigo-700 hover:underline">{f.full_name}</Link>
                        )}
                        {f.date_of_birth && <div className="text-xs text-stone-500">Age {yearsSince(f.date_of_birth)}</div>}
                      </div>
                      <form action={setFamilyRole.bind(null, id, f.id)} className="flex items-center gap-1">
                        <select name="family_role" defaultValue={f.family_role ?? ""} aria-label={`Role of ${f.full_name}`} className="rounded border border-stone-300 bg-white px-1.5 py-1 text-xs">
                          <option value="" disabled>Role…</option>
                          {FAMILY_ROLES.map((r) => <option key={r}>{r}</option>)}
                        </select>
                        <button className="text-xs text-indigo-700 hover:underline">Set</button>
                      </form>
                      <form action={removeFromFamily.bind(null, id, f.id)}>
                        <ConfirmButton message={`Remove ${f.full_name} from this family?`}>
                          <span aria-label={`Remove ${f.full_name} from the family`}><Icon name="close" className="h-4 w-4" /></span>
                        </ConfirmButton>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              {family.length === 0 && (
                <p className="mb-3 text-sm text-stone-500">Link the spouse, children and other relatives who are also on the register.</p>
              )}
              {others.length > 0 ? (
                <form action={addFamilyMember.bind(null, id)} className="flex flex-wrap items-end gap-2">
                  <select name="member_id" required defaultValue="" aria-label="Family member" className={`${input} min-w-0 flex-1 py-1.5`}>
                    <option value="" disabled>Add a family member…</option>
                    {others.map((o) => (
                      <option key={o.id} value={o.id}>{o.full_name}{o.member_no ? ` (${o.member_no})` : ""}</option>
                    ))}
                  </select>
                  <select name="family_role" required defaultValue="" aria-label="Their role" className={`${input} w-32 py-1.5`}>
                    <option value="" disabled>As…</option>
                    {FAMILY_ROLES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                  <button className={btnGhost}>Add</button>
                </form>
              ) : (
                <p className="text-xs text-stone-500">
                  Register the relative as a member first (untick &ldquo;welfare scheme&rdquo; if they aren&apos;t in it).
                </p>
              )}
            </Card>
          </div>

          <div id="volunteering" className="scroll-mt-20">
            <Card title="Volunteering" icon="volunteer" tone="rose">
              {!volunteer ? (
                member.status === "active" ? (
                  <form action={registerVolunteer.bind(null, `${back}#volunteering`)} className="space-y-3">
                    <input type="hidden" name="member_id" value={id} />
                    <p className="text-sm text-stone-500">Not a volunteer. Register them to put them on ministry teams and the rota.</p>
                    <input name="skills" aria-label="Skills and gifts" placeholder="Skills and gifts (optional)" className={input} />
                    <input name="availability" aria-label="Available" placeholder="When they're available (optional)" className={input} />
                    <button className={btnGhost}>Register as volunteer</button>
                  </form>
                ) : (
                  <p className="text-sm text-stone-500">Not a volunteer.</p>
                )
              ) : (
                <>
                  <dl className="mb-3 grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: "Served", value: served.served },
                      { label: "Absent", value: served.absent },
                      { label: "Last served", value: served.last ? dateLabel(served.last) : "—" },
                    ].map((x) => (
                      <div key={x.label} className="rounded-md bg-stone-50 px-2 py-1.5">
                        <dt className="text-[11px] text-stone-500">{x.label}</dt>
                        <dd className="text-sm font-semibold tabular-nums">{x.value}</dd>
                      </div>
                    ))}
                  </dl>
                  {!volunteer.active && <p className="mb-2 text-sm font-medium text-stone-500">Stepped down from volunteering.</p>}
                  <div className="mb-3 text-sm">
                    <span className="text-xs text-stone-500">Teams: </span>
                    {teams.length === 0 ? (
                      <span className="text-stone-500">none yet</span>
                    ) : (
                      teams.map((t, i) => (
                        <span key={t.id}>
                          {i > 0 && ", "}
                          <Link href={`/volunteers/teams/${t.id}`} className="text-indigo-700 hover:underline">{t.name}</Link>
                          {t.position && <span className="text-stone-500"> ({t.position})</span>}
                        </span>
                      ))
                    )}
                  </div>
                  {serving.length > 0 && <div className="mb-3"><Rota shifts={serving} back={`${back}#volunteering`} show={["team"]} /></div>}
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-indigo-700">Volunteer details</summary>
                    <form action={updateVolunteer.bind(null, id)} className="mt-2 space-y-2">
                      <div>
                        <label className={label}>Skills and gifts</label>
                        <input name="skills" defaultValue={volunteer.skills ?? ""} className={input} />
                      </div>
                      <div>
                        <label className={label}>Available</label>
                        <input name="availability" defaultValue={volunteer.availability ?? ""} className={input} />
                      </div>
                      <div>
                        <label className={label}>Notes</label>
                        <textarea name="notes" rows={2} defaultValue={volunteer.notes ?? ""} className={input} />
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="active" defaultChecked={volunteer.active} className="h-4 w-4 accent-indigo-700" />
                        Still volunteering
                      </label>
                      <p className="text-xs text-stone-500">Volunteer since {dateLabel(volunteer.since)}</p>
                      <div className="flex items-center gap-4">
                        <button className={btnGhost}>Save</button>
                        <ConfirmButton message="Remove them from the volunteer register and every team? Their serving record is kept." formAction={removeVolunteer.bind(null, id)}>
                          Remove from register
                        </ConfirmButton>
                      </div>
                    </form>
                  </details>
                </>
              )}
            </Card>
          </div>

          {events.length > 0 && (
            <Card title="Events" icon="event" tone="cyan" count={events.length}>
              <ul className="-my-1 divide-y divide-stone-100">
                {events.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div>
                      <Link href={`/events/${e.event_id}`} className="font-medium text-indigo-700 hover:underline">{e.title}</Link>
                      <div className="text-xs text-stone-500">{dateRange(e.starts_on, e.ends_on)}{e.people > 1 && ` · ${e.people} people`}</div>
                    </div>
                    <span className="text-xs text-stone-500">
                      {e.attended ? "Came" : e.ends_on < day ? "Didn't come" : "Registered"}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {(member.in_welfare || cases.length > 0) && (
          <Card
            title="Bereavement cases"
            icon="bereavement"
            tone="violet"
            count={cases.length}
            footer={<Link href={`/bereavements/new?member=${id}`} className="text-indigo-700 hover:underline">Record bereavement</Link>}
          >
            {cases.length === 0 ? (
              <p className="text-sm text-stone-500">No bereavements recorded.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {cases.map((c) => (
                  <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link href={`/bereavements/${c.id}`} className="font-medium text-indigo-700 hover:underline">{c.deceased_name}</Link>
                    <dl className="mt-1 grid grid-cols-[6.5rem_1fr] gap-y-0.5 text-sm">
                      <dt className="text-stone-500">Relationship:</dt><dd>{c.relationship}</dd>
                      <dt className="text-stone-500">Date of death:</dt><dd>{dateLabel(c.date_of_death)}</dd>
                      <dt className="text-stone-500">Status:</dt><dd><CaseStatusBadge status={c.status} /></dd>
                      <dt className="text-stone-500">Total spent:</dt><dd className="tabular-nums">{money(c.total, currency)}</dd>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          )}

          {(member.in_welfare || supportTotal > 0) && (
          <Card title="Welfare support received" icon="bereavement" tone="rose">
            <div className="text-2xl font-semibold tabular-nums">{money(supportTotal, currency)}</div>
            <div className="mt-1 text-xs text-stone-500">Paid from the fund for this member&apos;s bereavement cases.</div>
          </Card>
          )}

          {member.status !== "deceased" && (
            <Card title="Member portal" icon="qr" tone="cyan">
              <div className="flex gap-4">
                <div className="shrink-0 text-center">
                  <div className="h-32 w-32 rounded-md border border-stone-200 bg-white p-1.5 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                  {member.member_no && <div className="mt-1 text-xs font-semibold">#{member.member_no}</div>}
                </div>
                <div className="min-w-0 space-y-2 text-sm">
                  <p className="text-stone-600">The member scans this or opens the link, then enters their PIN.</p>
                  <a href={portalUrl} target="_blank" className="block break-all text-xs text-indigo-700 hover:underline">{portalUrl}</a>
                </div>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                {member.setup_code ? (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                    <div className="text-xs font-semibold uppercase tracking-wide">Setup code</div>
                    <div className="mt-1 font-mono text-2xl font-bold tracking-widest">{member.setup_code}</div>
                    <div className="mt-1 text-xs">The member hasn&apos;t created a PIN yet. Send them the link and this code.</div>
                  </div>
                ) : (
                  <p className={pinLocked ? "font-medium text-rose-700" : "font-medium text-emerald-700"}>
                    {pinLocked ? "Locked after too many wrong PINs. Resetting the PIN unlocks it." : "The member has created their PIN."}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {share.sms ? (
                    <a href={share.sms} className={btn}>Send by SMS</a>
                  ) : (
                    <span className="self-center text-xs text-stone-500">Add a phone number to send by SMS.</span>
                  )}
                  <a href={share.whatsapp} target="_blank" className={btnGhost}>WhatsApp</a>
                  <CopyButton text={invite} className={btnGhost} />
                </div>
                <p className="rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-700">{invite}</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  {member.pin_hash && (
                    <form action={resetMemberPin.bind(null, id)}>
                      <ConfirmButton message="Reset this member's PIN? They will need a new setup code to create a new one.">
                        Reset PIN
                      </ConfirmButton>
                    </form>
                  )}
                  <form action={reissuePortalQr.bind(null, id)}>
                    <ConfirmButton message="Issue a new QR code? The old code will stop working.">Issue new QR code</ConfirmButton>
                  </form>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
