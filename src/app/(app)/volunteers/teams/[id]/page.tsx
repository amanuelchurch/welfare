import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type MinistryTeam } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, dateLabel, today } from "@/lib/format";
import { rota } from "@/lib/volunteers";
import { addTeamMember, removeTeamMember, scheduleShift, setTeamPosition } from "@/app/actions/volunteers";
import { ConfirmButton } from "@/components/confirm-button";
import { Icon } from "@/components/icons";
import { Rota } from "@/components/rota";
import { btn, btnGhost, Card, Field, Flash, input, label, PageHeader, Section } from "@/components/ui";

type TeamMember = {
  id: number;
  full_name: string;
  phone: string | null;
  position: string | null;
  served: number;
  absent: number;
};

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const now = today();
  const [[team], members, others, upcoming, past, events] = await Promise.all([
    sql<(MinistryTeam & { leader: string | null; leader_phone: string | null })[]>`
      SELECT t.*, l.full_name AS leader, l.phone AS leader_phone
      FROM ministry_teams t LEFT JOIN members l ON l.id = t.leader_id WHERE t.id = ${id}`,
    sql<TeamMember[]>`
      SELECT m.id, m.full_name, m.phone, tm.position,
        (SELECT COUNT(*)::int FROM volunteer_shifts s WHERE s.member_id = m.id AND s.team_id = ${id} AND s.status = 'served') AS served,
        (SELECT COUNT(*)::int FROM volunteer_shifts s WHERE s.member_id = m.id AND s.team_id = ${id} AND s.status = 'absent') AS absent
      FROM team_members tm JOIN members m ON m.id = tm.member_id
      WHERE tm.team_id = ${id}
      ORDER BY m.id = (SELECT leader_id FROM ministry_teams WHERE id = ${id}) DESC NULLS LAST, lower(m.full_name)`,
    sql<{ id: number; full_name: string; volunteer: boolean }[]>`
      SELECT m.id, m.full_name, EXISTS (SELECT 1 FROM volunteers v WHERE v.member_id = m.id AND v.active) AS volunteer
      FROM members m
      WHERE m.status = 'active' AND NOT EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = ${id} AND tm.member_id = m.id)
      ORDER BY 3 DESC, lower(m.full_name)`,
    rota(sql`s.team_id = ${id} AND s.serves_on >= ${now}`),
    rota(sql`s.team_id = ${id} AND s.serves_on < ${now} AND s.serves_on >= ${addDays(now, -42)}`),
    sql<{ id: number; title: string; starts_on: string }[]>`
      SELECT id, title, starts_on FROM events WHERE ends_on >= ${now} AND starts_on <= ${addDays(now, 120)} ORDER BY starts_on`,
  ]);
  if (!team) notFound();
  const back = `/volunteers/teams/${id}`;
  const edit = `${back}/edit`;

  return (
    <>
      <PageHeader
        icon="volunteer"
        tone="rose"
        eyebrow="Ministry team"
        title={team.name}
        subtitle={`${members.length} ${members.length === 1 ? "volunteer" : "volunteers"}${team.leader ? ` · led by ${team.leader}` : ""}`}
        actions={
          <>
            {members.length > 0 && <Link href={`/messages/new?audience=team:${id}`} className={btnGhost}>Message team</Link>}
            <Link href={edit} className={btnGhost}>Edit</Link>
          </>
        }
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <Card>
            <Section title="About">
              <Field label="Leader" editHref={edit}>
                {team.leader_id && team.leader && (
                  <>
                    <Link href={`/members/${team.leader_id}`} className="text-indigo-700 hover:underline">{team.leader}</Link>
                    {team.leader_phone && (
                      <div><a href={`tel:${team.leader_phone}`} className="text-indigo-700 hover:underline">{team.leader_phone}</a></div>
                    )}
                  </>
                )}
              </Field>
              <Field label="Positions" editHref={edit}>{team.positions.join(", ")}</Field>
              <Field label="About" editHref={edit}>
                {team.description && <span className="whitespace-pre-wrap">{team.description}</span>}
              </Field>
            </Section>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card title="Team members" icon="members" tone="indigo" count={members.length}>
            {members.length === 0 ? (
              <p className="mb-4 text-sm text-stone-500">No one is on this team yet.</p>
            ) : (
              <ul className="-mt-1 mb-4 divide-y divide-stone-100">
                {members.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <div className="min-w-0 flex-1">
                      <Link href={`/members/${m.id}#volunteering`} className="text-sm font-medium text-indigo-700 hover:underline">{m.full_name}</Link>
                      <div className="text-xs text-stone-500">
                        {m.phone && <><a href={`tel:${m.phone}`} className="hover:underline">{m.phone}</a> · </>}
                        served {m.served} {m.served === 1 ? "time" : "times"}
                        {m.absent > 0 && <span className="text-rose-700"> · absent {m.absent}</span>}
                      </div>
                    </div>
                    <form action={setTeamPosition.bind(null, id, m.id)} className="flex items-center gap-1">
                      <select name="position" defaultValue={m.position ?? ""} aria-label={`Position of ${m.full_name}`} className="max-w-[9rem] rounded border border-stone-300 bg-white px-1.5 py-1 text-xs">
                        <option value="">No position</option>
                        {[...new Set([...team.positions, ...(m.position ? [m.position] : [])])].map((p) => <option key={p}>{p}</option>)}
                      </select>
                      <button className="text-xs text-indigo-700 hover:underline">Set</button>
                    </form>
                    <form action={removeTeamMember.bind(null, id, m.id)}>
                      <ConfirmButton message={`Take ${m.full_name} off ${team.name}?`} className="text-stone-400 hover:text-rose-700">
                        <span className="sr-only">Remove {m.full_name}</span>
                        <Icon name="close" className="h-4 w-4" />
                      </ConfirmButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {others.length > 0 && (
              <form action={addTeamMember.bind(null, id)} className="flex flex-wrap gap-2">
                <select name="member_id" required defaultValue="" aria-label="Member to add" className={`${input} min-w-0 flex-1 py-1.5`}>
                  <option value="" disabled>Add a member…</option>
                  {others.map((o) => (
                    <option key={o.id} value={o.id}>{o.full_name}{o.volunteer ? "" : " (not yet a volunteer)"}</option>
                  ))}
                </select>
                <select name="position" defaultValue="" aria-label="Their position" className={`${input} w-36 py-1.5`}>
                  <option value="">Position…</option>
                  {team.positions.map((p) => <option key={p}>{p}</option>)}
                </select>
                <button className={btnGhost}>Add</button>
              </form>
            )}
            <p className="mt-2 text-xs text-stone-500">Members who aren&apos;t volunteers yet are registered as one when added.</p>
          </Card>
        </div>

        <div id="rota" className="scroll-mt-20 space-y-4 lg:col-span-4">
          <Card title="Schedule a volunteer" icon="calendar" tone="emerald">
            {members.length === 0 ? (
              <p className="text-sm text-stone-500">Add volunteers to the team first.</p>
            ) : (
              <form action={scheduleShift.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={label}>Who</label>
                  <select name="member_id" required defaultValue="" className={input}>
                    <option value="" disabled>Choose…</option>
                    {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}{m.position ? ` (${m.position})` : ""}</option>)}
                  </select>
                </div>
                <div>
                  <label className={label}>Date</label>
                  <input name="serves_on" type="date" required min={now} defaultValue={now} className={input} />
                </div>
                <div>
                  <label className={label}>Time</label>
                  <input name="start_time" type="time" className={input} />
                </div>
                <div>
                  <label className={label}>Position</label>
                  <select name="position" defaultValue="" className={input}>
                    <option value="">Their usual position</option>
                    {team.positions.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className={label}>Repeat</label>
                  <select name="weeks" defaultValue="1" className={input}>
                    <option value="1">Just this date</option>
                    {[2, 3, 4, 6, 8, 12].map((w) => <option key={w} value={w}>Weekly, {w} weeks</option>)}
                  </select>
                </div>
                {events.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className={label}>For an event</label>
                    <select name="event_id" defaultValue="" className={input}>
                      <option value="">—</option>
                      {events.map((e) => <option key={e.id} value={e.id}>{e.title} · {dateLabel(e.starts_on)}</option>)}
                    </select>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <button className={btn}>Add to rota</button>
                </div>
              </form>
            )}
          </Card>

          <Card title="Rota" icon="clock" tone="sky" count={upcoming.length}>
            {upcoming.length + past.length === 0 ? (
              <p className="text-sm text-stone-500">No one is scheduled yet.</p>
            ) : (
              <>
                {upcoming.length > 0 ? <Rota shifts={upcoming} back={back} show={["member"]} /> : <p className="text-sm text-stone-500">Nothing coming up.</p>}
                {past.length > 0 && (
                  <details className="mt-4 border-t border-stone-100 pt-3">
                    <summary className="cursor-pointer text-sm font-medium text-stone-600">Last 6 weeks ({past.length})</summary>
                    <div className="mt-3"><Rota shifts={past} back={back} show={["member"]} /></div>
                  </details>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
