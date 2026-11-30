import Link from "next/link";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { today } from "@/lib/format";
import { createBereavement } from "@/app/actions/bereavements";
import { btn, btnGhost, Card, Empty, Flash, input, label, PageHeader } from "@/components/ui";

export default async function NewBereavementPage({
  searchParams,
}: {
  searchParams: Promise<{ member?: string; error?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const { relationships } = await getSettings();
  const members = await sql<{ id: number; full_name: string; member_no: string | null }[]>`
    SELECT id, full_name, member_no FROM members WHERE in_welfare ORDER BY lower(full_name)`;
  const back = sp.member ? `/bereavements/new?member=${sp.member}` : "/bereavements/new";

  return (
    <>
      <PageHeader icon="bereavement" tone="violet" eyebrow="Bereavements"
        title="Record bereavement"
        subtitle="Record the death first; on the next page you add each expense (coffin, transport, food…) with its cost."
      />
      <Flash error={sp.error} />
      <Card>
        {members.length === 0 ? (
          <Empty href="/members/new" cta="Register member">Register a member of the welfare scheme first.</Empty>
        ) : (
          <form action={createBereavement} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="back" value={back} />
            <div className="sm:col-span-2">
              <label className={label}>Member who lost a loved one *</label>
              <select name="member_id" required defaultValue={sp.member ?? ""} className={input}>
                <option value="" disabled>Choose a member…</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}{m.member_no ? ` (${m.member_no})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Name of the deceased *</label>
              <input name="deceased_name" required className={input} />
            </div>
            <div>
              <label className={label}>Relationship to the member *</label>
              <input name="relationship" required list="relationships" className={input} placeholder="Pick or type…" />
              <datalist id="relationships">
                {relationships.map((r) => <option key={r} value={r} />)}
              </datalist>
              <p className="mt-1 text-xs text-stone-500">Choosing &ldquo;Self (member)&rdquo; marks the member as deceased.</p>
            </div>
            <div>
              <label className={label}>Date of death *</label>
              <input name="date_of_death" type="date" required defaultValue={today()} className={input} />
            </div>
            <div className="sm:col-span-2">
              <label className={label}>Notes</label>
              <textarea name="notes" rows={3} className={input} placeholder="Funeral date and place, contact person, etc." />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <button className={btn}>Save and add expenses</button>
              <Link href="/bereavements" className={btnGhost}>Cancel</Link>
            </div>
          </form>
        )}
      </Card>
    </>
  );
}
