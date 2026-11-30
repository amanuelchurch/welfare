import Link from "next/link";
import type { ReactNode } from "react";
import type { Member } from "@/lib/db";
import { btn, btnGhost, input, label } from "./ui";

export const MARITAL_STATUSES = ["Single", "Married", "Widowed", "Divorced", "Separated"];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
      <legend className="mb-1 w-full border-b border-stone-200 pb-1.5 text-sm font-semibold text-stone-900">{title}</legend>
      {children}
    </fieldset>
  );
}

export function MemberForm({
  action,
  member,
  defaultDues,
  cellGroups,
  knownTags,
  cancelHref,
}: {
  action: (form: FormData) => Promise<void>;
  member?: Partial<Member>;
  defaultDues: number;
  cellGroups: { id: number; name: string }[];
  knownTags: string[];
  cancelHref: string;
}) {
  return (
    <form action={action} className="grid gap-6 sm:grid-cols-2">
      <Group title="Personal">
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
          <label className={label}>Date of birth</label>
          <input name="date_of_birth" type="date" defaultValue={member?.date_of_birth ?? ""} className={input} />
        </div>
        <div>
          <label className={label}>Occupation</label>
          <input name="occupation" defaultValue={member?.occupation ?? ""} className={input} />
        </div>
        <div>
          <label className={label}>Marital status</label>
          <select name="marital_status" defaultValue={member?.marital_status ?? ""} className={input}>
            <option value="">—</option>
            {MARITAL_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>Wedding date</label>
          <input name="wedding_date" type="date" defaultValue={member?.wedding_date ?? ""} className={input} />
        </div>
      </Group>

      <Group title="Contact">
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
          <label className={label}>Emergency contact</label>
          <input name="emergency_name" defaultValue={member?.emergency_name ?? ""} className={input} placeholder="Name and relationship" />
        </div>
        <div>
          <label className={label}>Emergency contact phone</label>
          <input name="emergency_phone" type="tel" defaultValue={member?.emergency_phone ?? ""} className={input} />
        </div>
      </Group>

      <Group title="Church">
        <div>
          <label className={label}>Home cell group</label>
          <select name="cell_group_id" defaultValue={member?.cell_group_id ?? ""} className={input}>
            <option value="">Not in a cell group</option>
            {cellGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          {cellGroups.length === 0 && (
            <p className="mt-1 text-xs text-stone-500">
              No cell groups yet. <Link href="/groups" className="text-indigo-700 hover:underline">Create them</Link> first.
            </p>
          )}
        </div>
        <div>
          <label className={label}>Church membership date</label>
          <input name="membership_date" type="date" defaultValue={member?.membership_date ?? ""} className={input} />
        </div>
        <div>
          <label className={label}>Baptism date</label>
          <input name="baptism_date" type="date" defaultValue={member?.baptism_date ?? ""} className={input} />
        </div>
        <div>
          <label className={label}>Previous church</label>
          <input name="previous_church" defaultValue={member?.previous_church ?? ""} className={input} />
        </div>
        <div className="sm:col-span-2">
          <label className={label}>Ministries and tags</label>
          <input name="tags" defaultValue={member?.tags?.join(", ") ?? ""} className={input} placeholder="e.g. Choir, Ushers, Youth" />
          <p className="mt-1 text-xs text-stone-500">
            Separate with commas.{knownTags.length > 0 && <> In use: {knownTags.join(", ")}</>}
          </p>
        </div>
      </Group>

      <Group title="Welfare">
        <label className="flex items-start gap-3 sm:col-span-2">
          <input name="in_welfare" type="checkbox" defaultChecked={member?.in_welfare ?? true} className="mt-0.5 h-4 w-4 accent-indigo-700" />
          <span className="text-sm">
            <span className="font-medium text-stone-900">Member of the welfare scheme</span>
            <span className="block text-stone-500">
              Pays the monthly contribution and can receive bereavement support. Untick for church members who aren&apos;t in the scheme.
            </span>
          </span>
        </label>
        <div>
          <label className={label}>Date joined *</label>
          <input name="join_date" type="date" required defaultValue={member?.join_date} className={input} />
        </div>
        <div>
          <label className={label}>Monthly contribution</label>
          <input
            name="monthly_dues"
            type="number"
            step="0.01"
            min="0"
            defaultValue={member?.monthly_dues ?? defaultDues}
            className={input}
          />
          <p className="mt-1 text-xs text-stone-500">Not used for members outside the welfare scheme.</p>
        </div>
        <div>
          <label className={label}>Status</label>
          <select name="status" defaultValue={member?.status ?? "active"} className={input}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="deceased">Deceased</option>
          </select>
        </div>
      </Group>

      <div className="sm:col-span-2">
        <label className={label}>Notes</label>
        <textarea name="notes" rows={3} defaultValue={member?.notes ?? ""} className={input} placeholder="Anything else worth keeping" />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button className={btn}>Save member</button>
        <Link href={cancelHref} className={btnGhost}>Cancel</Link>
      </div>
    </form>
  );
}
