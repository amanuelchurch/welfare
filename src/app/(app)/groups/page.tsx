import Link from "next/link";
import { sql, type CellGroup } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dateLabel } from "@/lib/format";
import { Icon } from "@/components/icons";
import { btn, btnGhost, Empty, ExportLink, Flash, PageHeader } from "@/components/ui";

type Row = CellGroup & {
  leader: string | null;
  members: number;
  last_met: string | null;
  last_present: number | null;
};

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const [groups, [{ n: unassigned }]] = await Promise.all([
    sql<Row[]>`
      SELECT g.*, l.full_name AS leader,
        (SELECT COUNT(*)::int FROM members m WHERE m.cell_group_id = g.id AND m.status = 'active') AS members,
        last.met_on AS last_met,
        (SELECT COUNT(*)::int FROM cell_attendance a WHERE a.meeting_id = last.id) AS last_present
      FROM cell_groups g
      LEFT JOIN members l ON l.id = g.leader_id
      LEFT JOIN LATERAL (
        SELECT id, met_on FROM cell_meetings c WHERE c.cell_group_id = g.id ORDER BY met_on DESC LIMIT 1
      ) last ON true
      ORDER BY lower(g.name)`,
    sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM members WHERE status = 'active' AND cell_group_id IS NULL`,
  ]);
  const total = groups.reduce((s, g) => s + g.members, 0);

  return (
    <>
      <PageHeader
        icon="groups"
        tone="amber"
        title="Home cell groups"
        subtitle={`${groups.length} ${groups.length === 1 ? "group" : "groups"} · ${total} active members in a group`}
        actions={
          <>
            {groups.length > 0 && <ExportLink kind="attendance">Export attendance</ExportLink>}
            <Link href="/groups/new" className={btn}>New group</Link>
          </>
        }
      />
      <Flash saved={sp.saved} />

      {unassigned > 0 && groups.length > 0 && (
        <Link
          href="/members?cell=none"
          className="mb-4 block rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <span className="font-semibold">{unassigned} active member{unassigned > 1 ? "s are" : " is"} not in a cell group</span> → see who
        </Link>
      )}

      {groups.length === 0 ? (
        <Empty href="/groups/new" cta="Create the first group">
          No cell groups yet. Create one for each home fellowship, then add members to it.
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <Link
              key={g.id}
              href={`/groups/${g.id}`}
              className="group rounded-lg border border-stone-200 bg-white p-5 shadow-sm hover:border-indigo-300 hover:shadow"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-semibold text-indigo-800 group-hover:underline">{g.name}</h2>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                  {g.members} {g.members === 1 ? "member" : "members"}
                </span>
              </div>
              <dl className="mt-3 space-y-1.5 text-sm text-stone-700">
                <div className="flex gap-2">
                  <Icon name="calendar" className="h-4 w-4 shrink-0 text-stone-400" />
                  {g.meeting_day ? `${g.meeting_day}s${g.meeting_time ? ` at ${g.meeting_time}` : ""}` : <span className="text-stone-400">No meeting day set</span>}
                </div>
                {g.location && (
                  <div className="flex gap-2">
                    <Icon name="home" className="h-4 w-4 shrink-0 text-stone-400" />
                    {g.location}
                  </div>
                )}
                <div className="flex gap-2">
                  <Icon name="member" className="h-4 w-4 shrink-0 text-stone-400" />
                  {g.leader ? `Led by ${g.leader}` : <span className="text-stone-400">No leader</span>}
                </div>
              </dl>
              <div className="mt-3 border-t border-stone-100 pt-2 text-xs text-stone-500">
                {g.last_met ? `Last met ${dateLabel(g.last_met)} · ${g.last_present} present` : "No attendance recorded yet"}
              </div>
            </Link>
          ))}
        </div>
      )}
      {groups.length > 0 && (
        <p className="mt-4 text-sm">
          <Link href="/members?cell=none" className={btnGhost}>Members without a group</Link>
        </p>
      )}
    </>
  );
}
