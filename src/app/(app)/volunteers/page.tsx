import Link from "next/link";
import { sql, type MinistryTeam } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, today } from "@/lib/format";
import { rota } from "@/lib/volunteers";
import { Rota } from "@/components/rota";
import { btn, btnGhost, Card, Empty, ExportLink, Flash, PageHeader, Stat } from "@/components/ui";

// How far ahead the rota on this page looks.
const AHEAD = 28;

export default async function VolunteersPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const now = today();
  const [teams, upcoming, unmarked, [stats]] = await Promise.all([
    sql<(MinistryTeam & { leader: string | null; members: number })[]>`
      SELECT t.*, l.full_name AS leader,
        (SELECT COUNT(*)::int FROM team_members tm WHERE tm.team_id = t.id) AS members
      FROM ministry_teams t LEFT JOIN members l ON l.id = t.leader_id
      ORDER BY lower(t.name)`,
    rota(sql`s.serves_on BETWEEN ${now} AND ${addDays(now, AHEAD)}`),
    rota(sql`s.serves_on < ${now} AND s.serves_on >= ${addDays(now, -60)} AND s.status = 'scheduled'`),
    sql<{ volunteers: number; served: number; absent: number }[]>`
      SELECT (SELECT COUNT(*)::int FROM volunteers WHERE active) AS volunteers,
        COUNT(*) FILTER (WHERE status = 'served')::int AS served,
        COUNT(*) FILTER (WHERE status = 'absent')::int AS absent
      FROM volunteer_shifts WHERE serves_on >= ${addDays(now, -90)} AND serves_on < ${now}`,
  ]);
  const marked = stats.served + stats.absent;

  return (
    <>
      <PageHeader
        icon="volunteer"
        tone="rose"
        title="Volunteers"
        subtitle={`${stats.volunteers} active ${stats.volunteers === 1 ? "volunteer" : "volunteers"} · ${teams.length} ministry ${teams.length === 1 ? "team" : "teams"}`}
        actions={
          <>
            <Link href="/volunteers/people" className={btnGhost}>Volunteer register</Link>
            {upcoming.length + unmarked.length > 0 && <ExportLink kind="rota">Export rota</ExportLink>}
            <Link href="/volunteers/teams/new" className={btn}>New team</Link>
          </>
        }
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {unmarked.length > 0 && (
            <Card title="Did they serve?" icon="check" tone="amber" count={unmarked.length}>
              <p className="-mt-2 mb-3 text-xs text-stone-500">Mark past dates so each volunteer&apos;s participation is counted.</p>
              <Rota shifts={unmarked} back="/volunteers" />
            </Card>
          )}
          <Card title={`Serving in the next ${AHEAD / 7} weeks`} icon="clock" tone="sky" count={upcoming.length}>
            {upcoming.length === 0 ? (
              <p className="text-sm text-stone-500">
                No one is on the rota yet. Open a team to schedule its volunteers.
              </p>
            ) : (
              <Rota shifts={upcoming} back="/volunteers" />
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <Stat
            label="Turned up (last 90 days)"
            value={marked ? `${Math.round((stats.served / marked) * 100)}%` : "—"}
            hint={marked ? `${stats.served} served · ${stats.absent} absent` : "Mark rota dates as served or absent to see this"}
            tone={marked && stats.absent / marked > 0.2 ? "bad" : "default"}
          />
          <Card title="Ministry teams" icon="volunteer" tone="rose" count={teams.length}>
            {teams.length === 0 ? (
              <Empty href="/volunteers/teams/new" cta="Create a team">
                No ministry teams yet. Create one for each ministry (ushers, choir, media…), then add volunteers.
              </Empty>
            ) : (
              <ul className="-my-1 divide-y divide-stone-100">
                {teams.map((t) => (
                  <li key={t.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/volunteers/teams/${t.id}`} className="font-medium text-indigo-700 hover:underline">{t.name}</Link>
                      <span className="text-xs text-stone-500">{t.members} {t.members === 1 ? "volunteer" : "volunteers"}</span>
                    </div>
                    <div className="text-xs text-stone-500">
                      {t.leader ? `Led by ${t.leader}` : "No leader"}
                      {t.positions.length > 0 && ` · ${t.positions.join(", ")}`}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
