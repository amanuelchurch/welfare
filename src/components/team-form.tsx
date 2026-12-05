import Link from "next/link";
import type { MinistryTeam } from "@/lib/db";
import { btn, btnGhost, input, label } from "./ui";

export function TeamForm({
  action,
  team,
  members,
  cancelHref,
}: {
  action: (form: FormData) => Promise<void>;
  team?: MinistryTeam;
  members: { id: number; full_name: string }[];
  cancelHref: string;
}) {
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className={label}>Team name *</label>
        <input name="name" required defaultValue={team?.name} className={input} placeholder="e.g. Ushers, Worship, Media, Children's church" />
      </div>
      <div>
        <label className={label}>Team leader</label>
        <select name="leader_id" defaultValue={team?.leader_id ?? ""} className={input}>
          <option value="">No leader yet</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Positions (one per line)</label>
        <textarea
          name="positions"
          rows={6}
          defaultValue={team?.positions.join("\n")}
          className={input}
          placeholder={"Team leader\nSound\nProjection\nCamera"}
        />
        <p className="mt-1 text-xs text-stone-500">The roles volunteers fill on this team.</p>
      </div>
      <div>
        <label className={label}>About the team</label>
        <textarea name="description" rows={6} defaultValue={team?.description ?? ""} className={input} placeholder="What the team does, when it serves…" />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <button className={btn}>Save team</button>
        <Link href={cancelHref} className={btnGhost}>Cancel</Link>
      </div>
    </form>
  );
}
