import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type Bereavement, type Member, type Payment } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { currentPeriod, dateLabel, money, periodLabel } from "@/lib/format";
import { unpaidMonths } from "@/lib/dues";
import { baseUrl, inviteMessage, isLocked, qrSvg, shareLinks } from "@/lib/portal";
import { deletePayment } from "@/app/actions/payments";
import { reissuePortalQr, resetMemberPin } from "@/app/actions/members";
import { ConfirmButton } from "@/components/confirm-button";
import { PaymentForm } from "@/components/payment-form";
import { MonthGrid } from "@/components/month-grid";
import { CopyButton } from "@/components/copy-button";
import { btn, btnGhost, Card, CaseStatusBadge, Empty, Flash, PageHeader, StatusBadge, Table, td, th } from "@/components/ui";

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
  const now = currentPeriod();
  const year = Number(sp.year) || Number(now.slice(0, 4));

  const byPeriod = new Map<string, number>();
  for (const p of payments) byPeriod.set(p.period, (byPeriod.get(p.period) ?? 0) + p.amount);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);

  // Months owed: from the month they joined up to this month, while active.
  const owed = unpaidMonths(member, byPeriod, now);
  const owedMonths = owed.length;
  const arrears = owed.reduce((s, m) => s + m.short, 0);

  const back = `/members/${id}`;
  const portalUrl = `${await baseUrl()}/m/${member.portal_token}`;
  const qr = await qrSvg(portalUrl);
  const invite = await inviteMessage(member, portalUrl);
  const share = await shareLinks(member.phone, invite);
  const pinLocked = isLocked(member);

  return (
    <>
      <PageHeader
        title={member.full_name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={member.status} />
            {member.member_no && <span>#{member.member_no}</span>}
            <span>Joined {dateLabel(member.join_date)}</span>
            <span>· {money(member.monthly_dues, currency)} / month</span>
          </span>
        }
        actions={
          <>
            <Link href={`/bereavements/new?member=${id}`} className={btnGhost}>Record bereavement</Link>
            <Link href={`/members/${id}/edit`} className={btn}>Edit</Link>
          </>
        }
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">Total contributed</div>
          <div className="mt-2 text-2xl font-bold tabular-nums">{money(totalPaid, currency)}</div>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">Outstanding</div>
          <div className={`mt-2 text-2xl font-bold tabular-nums ${arrears > 0 ? "text-rose-700" : "text-emerald-700"}`}>
            {money(arrears, currency)}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {member.status !== "active" ? "Not tracked (not active)" : owedMonths === 0 ? "Up to date" : `${owedMonths} month(s) not fully paid`}
          </div>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">Welfare support received</div>
          <div className="mt-2 text-2xl font-bold tabular-nums">{money(supportTotal, currency)}</div>
          <div className="mt-1 text-xs text-stone-500">{cases.length} bereavement case(s)</div>
        </div>
      </div>

      <div className="mt-6">
        <Card
          title={`Payments in ${year}`}
          actions={
            <div className="flex gap-3 text-sm">
              <Link href={`?year=${year - 1}`} className="text-indigo-700 hover:underline">← {year - 1}</Link>
              <Link href={`?year=${year + 1}`} className="text-indigo-700 hover:underline">{year + 1} →</Link>
            </div>
          }
        >
          <MonthGrid member={member} byPeriod={byPeriod} year={year} />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Card title="Record a payment">
            {member.status === "deceased" ? (
              <p className="text-sm text-stone-500">This member is marked as deceased.</p>
            ) : (
              <PaymentForm member={member} back={back} done={back} />
            )}
          </Card>
        </div>
        <div className="lg:col-span-3">
          <Card title="Payment history">
            {payments.length === 0 ? (
              <Empty>No payments recorded yet.</Empty>
            ) : (
              <Table
                head={
                  <tr>
                    <th className={th}>Month</th>
                    <th className={th}>Received</th>
                    <th className={th}>Method</th>
                    <th className={`${th} text-right`}>Amount</th>
                    <th className={th}></th>
                  </tr>
                }
              >
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className={td}>{periodLabel(p.period)}</td>
                    <td className={td}>
                      {dateLabel(p.paid_on)}
                      {p.reference && <div className="text-xs text-stone-500">Ref {p.reference}</div>}
                    </td>
                    <td className={td}>{p.method ?? "—"}</td>
                    <td className={`${td} text-right tabular-nums`}>{money(p.amount, currency)}</td>
                    <td className={`${td} text-right`}>
                      <form action={deletePayment.bind(null, p.id)}>
                        <ConfirmButton message={`Delete the ${periodLabel(p.period)} payment of ${money(p.amount, currency)}?`}>
                          Delete
                        </ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-6">
        <Card title="Bereavement cases">
          {cases.length === 0 ? (
            <Empty href={`/bereavements/new?member=${id}`} cta="Record bereavement">No bereavements recorded.</Empty>
          ) : (
            <Table
              head={
                <tr>
                  <th className={th}>Deceased</th>
                  <th className={th}>Relationship</th>
                  <th className={th}>Date of death</th>
                  <th className={th}>Status</th>
                  <th className={`${th} text-right`}>Total spent</th>
                </tr>
              }
            >
              {cases.map((c) => (
                <tr key={c.id} className="hover:bg-stone-50">
                  <td className={td}>
                    <Link href={`/bereavements/${c.id}`} className="font-medium text-indigo-800 hover:underline">{c.deceased_name}</Link>
                  </td>
                  <td className={td}>{c.relationship}</td>
                  <td className={td}>{dateLabel(c.date_of_death)}</td>
                  <td className={td}><CaseStatusBadge status={c.status} /></td>
                  <td className={`${td} text-right tabular-nums`}>{money(c.total, currency)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>

      {member.status !== "deceased" && (
        <div className="mt-6">
          <Card title="Member portal">
            <div className="flex flex-col gap-6 sm:flex-row">
              <div className="shrink-0 text-center">
                <div className="h-44 w-44 rounded-lg border border-stone-200 bg-white p-2 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
                {member.member_no && <div className="mt-2 text-sm font-semibold">#{member.member_no}</div>}
              </div>
              <div className="min-w-0 flex-1 space-y-4 text-sm">
                <p className="text-stone-600">
                  The member scans this code or taps the link, then enters their PIN to see their balance and pay online.
                </p>
                <a href={portalUrl} target="_blank" className="block break-all text-indigo-700 hover:underline">{portalUrl}</a>
                {member.setup_code ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                    <div className="text-xs font-semibold uppercase tracking-wide">Setup code</div>
                    <div className="mt-1 font-mono text-2xl font-bold tracking-widest">{member.setup_code}</div>
                    <div className="mt-1 text-xs">The member hasn&apos;t created a PIN yet. Send them the link and this code.</div>
                  </div>
                ) : (
                  <p className={pinLocked ? "font-medium text-rose-700" : "font-medium text-emerald-700"}>
                    {pinLocked ? "Locked after too many wrong PINs. Resetting the PIN unlocks it." : "The member has created their PIN."}
                  </p>
                )}
                <div>
                  <div className="mb-2 flex flex-wrap gap-2">
                    {share.sms ? (
                      <a href={share.sms} className={btn}>Send by SMS</a>
                    ) : (
                      <span className="self-center text-xs text-stone-500">Add a phone number to send by SMS.</span>
                    )}
                    <a href={share.whatsapp} target="_blank" className={btnGhost}>Send by WhatsApp</a>
                    <CopyButton text={invite} className={btnGhost} />
                  </div>
                  <p className="text-xs text-stone-500">
                    Opens the messaging app on your phone with this message ready to send:
                  </p>
                  <p className="mt-1 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-700">{invite}</p>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {member.pin_hash && (
                    <form action={resetMemberPin.bind(null, id)}>
                      <ConfirmButton message="Reset this member's PIN? They will need a new setup code to create a new one.">
                        Reset PIN (forgotten or locked)
                      </ConfirmButton>
                    </form>
                  )}
                  <form action={reissuePortalQr.bind(null, id)}>
                    <ConfirmButton message="Issue a new QR code? The old code will stop working.">Issue new QR code (if the card is lost)</ConfirmButton>
                  </form>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {(member.phone || member.email || member.address || member.notes) && (
        <div className="mt-6">
          <Card title="Contact & notes">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {member.phone && <div><dt className="text-stone-500">Phone</dt><dd>{member.phone}</dd></div>}
              {member.email && <div><dt className="text-stone-500">Email</dt><dd>{member.email}</dd></div>}
              {member.address && <div><dt className="text-stone-500">Address</dt><dd>{member.address}</dd></div>}
              {member.gender && <div><dt className="text-stone-500">Gender</dt><dd>{member.gender}</dd></div>}
              {member.notes && <div className="sm:col-span-2"><dt className="text-stone-500">Notes</dt><dd className="whitespace-pre-wrap">{member.notes}</dd></div>}
            </dl>
          </Card>
        </div>
      )}
    </>
  );
}
