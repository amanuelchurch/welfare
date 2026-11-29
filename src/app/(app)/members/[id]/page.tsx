import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type Bereavement, type Member, type Payment } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { currentPeriod, dateLabel, money, periodLabel } from "@/lib/format";
import { unpaidMonths } from "@/lib/dues";
import { baseUrl, inviteMessage, isLocked, qrSvg, shareLinks } from "@/lib/portal";
import { deletePayment } from "@/app/actions/payments";
import { removeMemberPhoto, reissuePortalQr, resetMemberPin, uploadMemberPhoto } from "@/app/actions/members";
import { photoUrl } from "@/lib/photos";
import { PhotoUpload } from "@/components/photo-upload";
import { ConfirmButton } from "@/components/confirm-button";
import { PaymentForm } from "@/components/payment-form";
import { MonthGrid } from "@/components/month-grid";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icons";
import { Avatar, btn, btnGhost, Card, CaseStatusBadge, Field, Flash, PageHeader, Section, StatusBadge } from "@/components/ui";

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

  return (
    <>
      <PageHeader
        eyebrow="Member"
        title={member.full_name}
        media={<Avatar name={member.full_name} src={photo} size="md" />}
        actions={
          <>
            <Link href={`/bereavements/new?member=${id}`} className={btnGhost}>Record bereavement</Link>
            <Link href={edit} className={btnGhost}>Edit</Link>
          </>
        }
      />
      <dl className="-mt-2 mb-4 grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border border-stone-200 bg-white px-5 py-3 shadow-sm sm:grid-cols-3 lg:grid-cols-5">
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
              <Field label="Date joined" editHref={edit}>{dateLabel(member.join_date)}</Field>
              <Field label="Monthly contribution" editHref={edit}>{money(member.monthly_dues, currency)}</Field>
              <Field label="Status" editHref={edit}><span className="capitalize">{member.status}</span></Field>
            </Section>
            <Section title="Get in Touch">
              <Field label="Phone" editHref={edit}>
                {member.phone && <a href={`tel:${member.phone}`} className="text-indigo-700 hover:underline">{member.phone}</a>}
              </Field>
              <Field label="Email" editHref={edit}>
                {member.email && <a href={`mailto:${member.email}`} className="text-indigo-700 hover:underline">{member.email}</a>}
              </Field>
              <Field label="Address" editHref={edit}>{member.address}</Field>
            </Section>
            <Section title="Notes" open={!!member.notes}>
              <Field label="Next of kin, family, other notes" editHref={edit}>
                {member.notes && <span className="whitespace-pre-wrap">{member.notes}</span>}
              </Field>
            </Section>
          </Card>
        </div>

        {/* Activity */}
        <div className="space-y-4 lg:col-span-5">
          <Card title="Record a payment" icon="payments" tone="emerald">
            {member.status === "deceased" ? (
              <p className="text-sm text-stone-500">This member is marked as deceased.</p>
            ) : (
              <PaymentForm member={member} back={back} done={back} />
            )}
          </Card>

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
        </div>

        {/* Related */}
        <div className="space-y-4 lg:col-span-4">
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

          <Card title="Welfare support received" icon="bereavement" tone="rose">
            <div className="text-2xl font-semibold tabular-nums">{money(supportTotal, currency)}</div>
            <div className="mt-1 text-xs text-stone-500">Paid from the fund for this member&apos;s bereavement cases.</div>
          </Card>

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
