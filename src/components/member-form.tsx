import Link from "next/link";
import type { Member } from "@/lib/db";
import { btn, btnGhost, input, label } from "./ui";

export function MemberForm({
  action,
  member,
  defaultDues,
  cancelHref,
}: {
  action: (form: FormData) => Promise<void>;
  member?: Partial<Member>;
  defaultDues: number;
  cancelHref: string;
}) {
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className={label}>Full name *</label>
        <input name="full_name" required defaultValue={member?.full_name} className={input} />
      </div>
      <div>
        <label className={label}>Member number</label>
        <input name="member_no" defaultValue={member?.member_no ?? ""} className={input} placeholder="Optional, e.g. M-001" />
      </div>
      <div>
        <label className={label}>Gender</label>
        <select name="gender" defaultValue={member?.gender ?? ""} className={input}>
          <option value="">—</option>
          <option>Male</option>
          <option>Female</option>
        </select>
      </div>
      <div>
        <label className={label}>Phone</label>
        <input name="phone" type="tel" defaultValue={member?.phone ?? ""} className={input} />
      </div>
      <div>
        <label className={label}>Email</label>
        <input name="email" type="email" defaultValue={member?.email ?? ""} className={input} />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Address</label>
        <input name="address" defaultValue={member?.address ?? ""} className={input} />
      </div>
      <div>
        <label className={label}>Date joined *</label>
        <input name="join_date" type="date" required defaultValue={member?.join_date} className={input} />
      </div>
      <div>
        <label className={label}>Monthly contribution *</label>
        <input
          name="monthly_dues"
          type="number"
          step="0.01"
          min="0"
          required
          defaultValue={member?.monthly_dues ?? defaultDues}
          className={input}
        />
      </div>
      <div>
        <label className={label}>Status</label>
        <select name="status" defaultValue={member?.status ?? "active"} className={input}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="deceased">Deceased</option>
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Notes</label>
        <textarea name="notes" rows={3} defaultValue={member?.notes ?? ""} className={input} placeholder="Next of kin, family members, etc." />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button className={btn}>Save member</button>
        <Link href={cancelHref} className={btnGhost}>Cancel</Link>
      </div>
    </form>
  );
}
