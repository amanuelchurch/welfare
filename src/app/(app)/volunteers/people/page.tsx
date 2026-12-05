import Link from "next/link";
import { sql, type Volunteer } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, dateLabel, shortDate, today } from "@/lib/format";
import { registerVolunteer } from "@/app/actions/volunteers";
import { btn, btnGhost, Card, Empty, ExportLink, Flash, input, label, PageHeader, Table, td, th } from "@/components/ui";

type Row = Volunteer & {
  full_name: string;
  phone: string | null;
  teams: string[];
  served: number;
  absent: number;
  last_served: string | null;
  next_on: string | null;
};

export default async function VolunteerRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; team?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const now = today();
  const yearAgo = addDays(now, -365);
  const teamId = Number(sp.team) || 0;
  const [rows, candidates, teams] = await Promise.all([
    sql<Row[]>`
      SELECT v.*, m.full_name, m.phone,
        COALESCE((SELECT array_agg(t.name || COALESCE(' (' || tm.position || ')', '') ORDER BY lower(t.name))
                  FROM team_members tm JOIN ministry_teams t ON t.id = tm.team_id WHERE tm.member_id = v.member_id), '{}') AS teams,
        (SELECT COUNT(*)::int FROM volunteer_shifts s WHERE s.member_id = v.member_id AND s.status = 'served' AND s.serves_on >= ${yearAgo}) AS served,
        (SELECT COUNT(*)::int FROM volunteer_shifts s WHERE s.member_id = v.member_id AND s.status = 'absent' AND s.serves_on >= ${yearAgo}) AS absent,
        (SELECT max(serves_on) FROM volunteer_shifts s WHERE s.member_id = v.member_id AND s.status = 'served') AS last_served,
        (SELECT min(serves_on) FROM volunteer_shifts s WHERE s.member_id = v.member_id AND s.status = 'scheduled' AND s.serves_on >= ${now}) AS next_on
      FROM volunteers v JOIN members m ON m.id = v.member_id
      WHERE m.status != 'deceased'
        ${teamId ? sql`AND EXISTS (SELECT 1 FROM team_members tm WHERE tm.member_id = v.member_id AND tm.team_id = ${teamId})` : sql``}
      ORDER BY v.active DESC, lower(m.full_name)`,
    sql<{ id: number; full_name: string }[]>`
      SELECT id, full_name FROM members m
      WHERE status = 'active' AND NOT EXISTS (SELECT 1 FROM volunteers v WHERE v.member_id = m.id AND v.active)
      ORDER BY lower(full_name)`,
    sql<{ id: number; name: string }[]>`SELECT id, name FROM ministry_teams ORDER BY lower(name)`,
  ]);

  return (
    <>
      <PageHeader
        icon="volunteer"
        tone="rose"
        eyebrow="Volunteers"
        title="Volunteer register"
        subtitle={`${rows.filter((r) => r.active).length} active · participation over the last 12 months`}
        actions={
          <>
            <Link href="/volunteers" className={btnGhost}>Rota & teams</Link>
            {rows.length > 0 && <ExportLink kind="volunteers">Export</ExportLink>}
          </>
        }
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card
            actions={
              teams.length > 0 && (
                <form className="flex items-center gap-2">
                  <select name="team" defaultValue={teamId || ""} aria-label="Team" className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm">
                    <option value="">All teams</option>
                    {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <button className="text-sm text-indigo-700 hover:underline">Show</button>
                </form>
              )
            }
            title="Volunteers"
            icon="members"
            tone="indigo"
            count={rows.length}
          >
            {rows.length === 0 ? (
              <Empty>No volunteers {teamId ? "on this team" : "registered yet"}.</Empty>
            ) : (
              <Table
                head={
                  <tr>
                    <th className={th}>Volunteer</th>
                    <th className={th}>Teams</th>
                    <th className={`${th} text-right`}>Served</th>
                    <th className={`${th} text-right`}>Absent</th>
                    <th className={th}>Next</th>
                  </tr>
                }
              >
                {rows.map((r) => (
                  <tr key={r.member_id} className={r.active ? "" : "opacity-60"}>
                    <td className={td}>
                      <Link href={`/members/${r.member_id}#volunteering`} className="font-medium text-indigo-700 hover:underline">{r.full_name}</Link>
                      {!r.active && <span className="ml-2 text-xs text-stone-500">(stepped down)</span>}
                      <div className="text-xs text-stone-500">
                        {[r.availability, r.skills].filter(Boolean).join(" · ") || `Since ${dateLabel(r.since)}`}
                      </div>
                    </td>
                    <td className={`${td} text-xs`}>{r.teams.join(", ") || <span className="text-stone-400">Not on a team</span>}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {r.served}
                      {r.last_served && <div className="text-xs text-stone-500">last {shortDate(r.last_served)}</div>}
                    </td>
                    <td className={`${td} text-right tabular-nums ${r.absent > 0 ? "text-rose-700" : ""}`}>{r.absent}</td>
                    <td className={`${td} whitespace-nowrap text-xs`}>{r.next_on ? shortDate(r.next_on) : "—"}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card title="Register a volunteer" icon="signup" tone="emerald">
            {candidates.length === 0 ? (
              <p className="text-sm text-stone-500">Every active member is already a volunteer.</p>
            ) : (
              <form action={registerVolunteer.bind(null, "/volunteers/people")} className="space-y-3">
                <div>
                  <label className={label}>Member</label>
                  <select name="member_id" required defaultValue="" className={input}>
                    <option value="" disabled>Choose…</option>
                    {candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={label}>Skills and gifts</label>
                  <input name="skills" className={input} placeholder="e.g. Sound desk, teaching children, driving" />
                </div>
                <div>
                  <label className={label}>Available</label>
                  <input name="availability" className={input} placeholder="e.g. Sunday mornings, weekday evenings" />
                </div>
                <div>
                  <label className={label}>Notes</label>
                  <textarea name="notes" rows={2} className={input} />
                </div>
                <button className={btn}>Register volunteer</button>
                <p className="text-xs text-stone-500">Then add them to a ministry team from the team&apos;s page.</p>
              </form>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
