import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type CellGroup, type CellMeeting } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dateLabel, today } from "@/lib/format";
import { photoPath } from "@/lib/photos";
import { addGroupMember, deleteMeeting, recordMeeting, removeGroupMember } from "@/app/actions/groups";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { Icon } from "@/components/icons";
import { Avatar, btn, btnGhost, Card, Field, Flash, input, label, PageHeader, Section } from "@/components/ui";

// How many recent meetings the attendance rate covers.
const RECENT = 8;

type GroupMember = {
  id: number;
  full_name: string;
  phone: string | null;
  email: string | null;
  portal_token: string;
  photo_v: number | null;
  attended: number;
};

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const [[group], meetings] = await Promise.all([
    sql<(CellGroup & { leader: string | null; leader_phone: string | null })[]>`
      SELECT g.*, l.full_name AS leader, l.phone AS leader_phone
      FROM cell_groups g LEFT JOIN members l ON l.id = g.leader_id WHERE g.id = ${id}`,
    sql<(CellMeeting & { present: string[] })[]>`
      SELECT c.*, COALESCE(array_agg(m.full_name ORDER BY lower(m.full_name)) FILTER (WHERE m.id IS NOT NULL), '{}') AS present
      FROM cell_meetings c
      LEFT JOIN cell_attendance a ON a.meeting_id = c.id
      LEFT JOIN members m ON m.id = a.member_id
      WHERE c.cell_group_id = ${id}
      GROUP BY c.id ORDER BY c.met_on DESC`,
  ]);
  if (!group) notFound();
  const recent = meetings.slice(0, RECENT).map((m) => m.id);

  const [members, others] = await Promise.all([
    sql<GroupMember[]>`
      SELECT m.id, m.full_name, m.phone, m.email, m.portal_token,
        (SELECT extract(epoch FROM updated_at)::int FROM member_photos ph WHERE ph.member_id = m.id) AS photo_v,
        (SELECT COUNT(*)::int FROM cell_attendance a WHERE a.member_id = m.id AND a.meeting_id = ANY(${recent}::int[])) AS attended
      FROM members m WHERE m.cell_group_id = ${id} AND m.status = 'active'
      ORDER BY m.id = ${group.leader_id ?? 0} DESC, lower(m.full_name)`,
    sql<{ id: number; full_name: string; group_name: string | null }[]>`
      SELECT m.id, m.full_name, g.name AS group_name
      FROM members m LEFT JOIN cell_groups g ON g.id = m.cell_group_id
      WHERE m.status = 'active' AND m.cell_group_id IS DISTINCT FROM ${id}
      ORDER BY m.cell_group_id IS NOT NULL, lower(m.full_name)`,
  ]);

  const phones = members.map((m) => m.phone).filter(Boolean).join(", ");
  const emails = members.map((m) => m.email).filter(Boolean).join(",");
  const edit = `/groups/${id}/edit`;
  const schedule = group.meeting_day ? `${group.meeting_day}s${group.meeting_time ? ` at ${group.meeting_time}` : ""}` : null;

  return (
    <>
      <PageHeader
        icon="groups"
        tone="amber"
        eyebrow="Cell group"
        title={group.name}
        subtitle={[schedule, group.location, `${members.length} ${members.length === 1 ? "member" : "members"}`].filter(Boolean).join(" · ")}
        actions={
          <>
            {emails && <a href={`mailto:?bcc=${encodeURIComponent(emails)}`} className={btnGhost}>Email all</a>}
            {phones && <CopyButton text={phones} className={btnGhost} label="Copy phone numbers" />}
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
                {group.leader_id && group.leader && (
                  <>
                    <Link href={`/members/${group.leader_id}`} className="text-indigo-700 hover:underline">{group.leader}</Link>
                    {group.leader_phone && (
                      <div><a href={`tel:${group.leader_phone}`} className="text-indigo-700 hover:underline">{group.leader_phone}</a></div>
                    )}
                  </>
                )}
              </Field>
              <Field label="Meets" editHref={edit}>{schedule}</Field>
              <Field label="Where" editHref={edit}>{group.location}</Field>
              <Field label="Notes" editHref={edit}>{group.notes && <span className="whitespace-pre-wrap">{group.notes}</span>}</Field>
            </Section>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card title="Members" icon="members" tone="indigo" count={members.length}>
            {members.length === 0 ? (
              <p className="mb-4 text-sm text-stone-500">No one is in this group yet.</p>
            ) : (
              <ul className="-mt-1 mb-4 divide-y divide-stone-100">
                {members.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-2">
                    <Avatar name={m.full_name} src={m.photo_v ? photoPath(m.portal_token, m.photo_v) : null} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/members/${m.id}`} className="text-sm font-medium text-indigo-700 hover:underline">{m.full_name}</Link>
                      {m.id === group.leader_id && (
                        <span className="ml-2 rounded-full bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">Leader</span>
                      )}
                      <div className="text-xs text-stone-500">
                        {m.phone && <a href={`tel:${m.phone}`} className="hover:underline">{m.phone}</a>}
                        {recent.length > 0 && (
                          <>
                            {m.phone && " · "}
                            came to {m.attended} of the last {recent.length} {recent.length === 1 ? "meeting" : "meetings"}
                          </>
                        )}
                      </div>
                    </div>
                    <form action={removeGroupMember.bind(null, id, m.id)}>
                      <ConfirmButton message={`Remove ${m.full_name} from ${group.name}?`} className="text-stone-400 hover:text-rose-700">
                        <span className="sr-only">Remove {m.full_name}</span>
                        <Icon name="close" className="h-4 w-4" />
                      </ConfirmButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {others.length > 0 && (
              <form action={addGroupMember.bind(null, id)} className="flex gap-2">
                <select name="member_id" required defaultValue="" aria-label="Member to add" className={`${input} min-w-0 flex-1 py-1.5`}>
                  <option value="" disabled>Add a member…</option>
                  {others.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.full_name}{o.group_name ? ` (move from ${o.group_name})` : ""}
                    </option>
                  ))}
                </select>
                <button className={btnGhost}>Add</button>
              </form>
            )}
          </Card>
        </div>

        <div id="attendance" className="scroll-mt-20 space-y-4 lg:col-span-4">
          <Card title="Take attendance" icon="check" tone="emerald">
            {members.length === 0 ? (
              <p className="text-sm text-stone-500">Add members to the group first.</p>
            ) : (
              <form action={recordMeeting.bind(null, id)} className="space-y-3">
                <div>
                  <label className={label}>Meeting date</label>
                  <input name="met_on" type="date" required max={today()} defaultValue={today()} className={input} />
                </div>
                <fieldset>
                  <legend className={label}>Who came?</legend>
                  <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-stone-200 p-2">
                    {members.map((m) => (
                      <label key={m.id} className="flex items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-stone-50">
                        <input type="checkbox" name="present" value={m.id} className="h-4 w-4 accent-indigo-700" />
                        {m.full_name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <label className={label}>Notes</label>
                  <input name="notes" className={input} placeholder="Topic, visitors, prayer requests…" />
                </div>
                <button className={btn}>Save attendance</button>
                <p className="text-xs text-stone-500">Saving the same date again replaces that day&apos;s register.</p>
              </form>
            )}
          </Card>

          <Card title="Meetings" icon="calendar" tone="sky" count={meetings.length}>
            {meetings.length === 0 ? (
              <p className="text-sm text-stone-500">No meetings recorded yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {meetings.map((m) => (
                  <li key={m.id} className="py-2 first:pt-0 last:pb-0">
                    <details>
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm">
                        <span className="font-medium">{dateLabel(m.met_on)}</span>
                        <span className="text-stone-500">{m.present.length} present</span>
                      </summary>
                      <div className="mt-1.5 space-y-1 text-xs text-stone-600">
                        {m.notes && <p className="italic">{m.notes}</p>}
                        <p>{m.present.length ? m.present.join(", ") : "No one marked present."}</p>
                        <form action={deleteMeeting.bind(null, id, m.id)}>
                          <ConfirmButton message={`Delete the ${dateLabel(m.met_on)} meeting?`}>Delete</ConfirmButton>
                        </form>
                      </div>
                    </details>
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
