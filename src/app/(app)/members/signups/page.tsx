import Link from "next/link";
import { sql, type Signup } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateLabel, dayOf } from "@/lib/format";
import { approveSignup, rejectSignup } from "@/app/actions/members";
import { ConfirmButton } from "@/components/confirm-button";
import { btn, btnGhost, Card, Empty, Flash, input, label, PageHeader } from "@/components/ui";

export default async function SignupsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const { defaultDues } = await getSettings();
  const signups = await sql<Signup[]>`
    SELECT id, full_name, gender, phone, email, address, created_at FROM signups ORDER BY created_at`;

  return (
    <>
      <PageHeader icon="signup" tone="amber" eyebrow="Members"
        title="Sign-ups waiting for approval"
        subtitle="People who registered themselves on the join page."
        actions={<Link href="/members" className={btnGhost}>Back to members</Link>}
      />
      <Flash error={sp.error} saved={sp.saved} />
      {signups.length === 0 ? (
        <Card>
          <Empty>No sign-ups waiting. Share the join link or QR code from Settings.</Empty>
        </Card>
      ) : (
        <div className="space-y-4">
          {signups.map((s) => (
            <Card key={s.id} title={s.full_name}>
              <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-4">
                <div><dt className="text-stone-500">Phone</dt><dd>{s.phone ?? "—"}</dd></div>
                <div><dt className="text-stone-500">Email</dt><dd className="break-all">{s.email ?? "—"}</dd></div>
                <div><dt className="text-stone-500">Address</dt><dd>{s.address ?? "—"}</dd></div>
                <div><dt className="text-stone-500">Registered</dt><dd>{dateLabel(dayOf(s.created_at))}{s.gender && ` · ${s.gender}`}</dd></div>
              </dl>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <form action={approveSignup.bind(null, s.id)} className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className={label}>Member number</label>
                    <input name="member_no" placeholder="Optional, e.g. M-001" className={`${input} w-40`} />
                  </div>
                  <div>
                    <label className={label}>Monthly contribution</label>
                    <input name="monthly_dues" type="number" step="0.01" min="0" required defaultValue={defaultDues} className={`${input} w-36`} />
                  </div>
                  <button className={btn}>Approve</button>
                </form>
                <form action={rejectSignup.bind(null, s.id)}>
                  <ConfirmButton message={`Reject and delete the sign-up from ${s.full_name}?`}>Reject</ConfirmButton>
                </form>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
