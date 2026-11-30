import Link from "next/link";
import type { CellGroup } from "@/lib/db";
import { btn, btnGhost, input, label } from "./ui";

export function GroupForm({
  action,
  group,
  members,
  weekdays,
  cancelHref,
}: {
  action: (form: FormData) => Promise<void>;
  group?: CellGroup;
  members: { id: number; full_name: string }[];
  weekdays: string[];
  cancelHref: string;
}) {
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className={label}>Group name *</label>
        <input name="name" required defaultValue={group?.name} className={input} placeholder="e.g. Bole cell, Hope house" />
      </div>
      <div>
        <label className={label}>Leader</label>
        <select name="leader_id" defaultValue={group?.leader_id ?? ""} className={input}>
          <option value="">No leader yet</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Meeting day</label>
        <select name="meeting_day" defaultValue={group?.meeting_day ?? ""} className={input}>
          <option value="">—</option>
          {weekdays.map((d) => <option key={d}>{d}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Meeting time</label>
        <input name="meeting_time" type="time" defaultValue={group?.meeting_time ?? ""} className={input} />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Where they meet</label>
        <input name="location" defaultValue={group?.location ?? ""} className={input} placeholder="Host's home, area or address" />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Notes</label>
        <textarea name="notes" rows={3} defaultValue={group?.notes ?? ""} className={input} />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button className={btn}>Save group</button>
        <Link href={cancelHref} className={btnGhost}>Cancel</Link>
      </div>
    </form>
  );
}
