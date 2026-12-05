"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sql, type ShiftStatus } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, optTime, str, today } from "@/lib/format";
import { FOLLOW_UPS, fill, queueMessage, sendDueMessages, shiftVars } from "@/lib/messaging";
import { getSettings } from "@/lib/settings";

// The message goes before any #section in `back`, or the page wouldn't see it.
const flash = (back: string, key: "error" | "saved", msg: string): never => {
  const [path, section] = back.split("#");
  return redirect(`${path}?${key}=${encodeURIComponent(msg)}${section ? `#${section}` : ""}`);
};
const fail = (back: string, msg: string) => flash(back, "error", msg);
const done = (back: string, msg: string) => flash(back, "saved", msg);

function readTeam(form: FormData, back: string) {
  const seen = new Set<string>();
  const t = {
    name: str(form, "name"),
    leader_id: Number(str(form, "leader_id")) || null,
    positions: str(form, "positions")
      .split(/[\n,]/)
      .map((p) => p.trim())
      .filter((p) => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase())),
    description: str(form, "description") || null,
  };
  if (!t.name) fail(back, "The team needs a name.");
  return t;
}

async function nameTaken(name: string, exceptId = 0) {
  return (await sql`SELECT 1 FROM ministry_teams WHERE lower(name) = lower(${name}) AND id != ${exceptId}`).length > 0;
}

/** Registers the member as a volunteer if they aren't one yet (or were stood down). */
async function ensureVolunteer(memberId: number) {
  await sql`
    INSERT INTO volunteers (member_id, since) VALUES (${memberId}, ${today()})
    ON CONFLICT (member_id) DO UPDATE SET active = true`;
}

/** The leader is on the team they lead. */
async function placeLeader(teamId: number, leaderId: number | null) {
  if (!leaderId) return;
  await ensureVolunteer(leaderId);
  await sql`
    INSERT INTO team_members (team_id, member_id, position) VALUES (${teamId}, ${leaderId}, 'Team leader')
    ON CONFLICT DO NOTHING`;
}

export async function createTeam(form: FormData) {
  await requireUser();
  const t = readTeam(form, "/volunteers/teams/new");
  if (await nameTaken(t.name)) fail("/volunteers/teams/new", `There is already a team called ${t.name}.`);
  const [created] = await sql<{ id: number }[]>`INSERT INTO ministry_teams ${sql(t)} RETURNING id`;
  await placeLeader(created.id, t.leader_id);
  revalidatePath("/volunteers", "layout");
  done(`/volunteers/teams/${created.id}`, "Ministry team created");
}

export async function updateTeam(id: number, form: FormData) {
  await requireUser();
  const back = `/volunteers/teams/${id}/edit`;
  const t = readTeam(form, back);
  if (await nameTaken(t.name, id)) fail(back, `There is already a team called ${t.name}.`);
  await sql`UPDATE ministry_teams SET ${sql(t)} WHERE id = ${id}`;
  await placeLeader(id, t.leader_id);
  revalidatePath("/volunteers", "layout");
  done(`/volunteers/teams/${id}`, "Changes saved");
}

/** Its volunteers stay registered; their rota for this team goes with it. */
export async function deleteTeam(id: number) {
  await requireUser();
  await sql`DELETE FROM ministry_teams WHERE id = ${id}`;
  revalidatePath("/volunteers", "layout");
  done("/volunteers", "Ministry team deleted");
}

/** Puts a member on the team in a position, registering them as a volunteer if needed. */
export async function addTeamMember(teamId: number, form: FormData) {
  await requireUser();
  const back = `/volunteers/teams/${teamId}`;
  const memberId = Number(str(form, "member_id"));
  if (!memberId) fail(back, "Choose the member to add.");
  const position = str(form, "position") || null;
  await ensureVolunteer(memberId);
  await sql`
    INSERT INTO team_members (team_id, member_id, position) VALUES (${teamId}, ${memberId}, ${position})
    ON CONFLICT (team_id, member_id) DO UPDATE SET position = EXCLUDED.position`;
  revalidatePath("/volunteers", "layout");
  done(back, "Added to the team");
}

export async function setTeamPosition(teamId: number, memberId: number, form: FormData) {
  await requireUser();
  await sql`
    UPDATE team_members SET position = ${str(form, "position") || null}
    WHERE team_id = ${teamId} AND member_id = ${memberId}`;
  revalidatePath("/volunteers", "layout");
  done(`/volunteers/teams/${teamId}`, "Position saved");
}

export async function removeTeamMember(teamId: number, memberId: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    await tx`DELETE FROM team_members WHERE team_id = ${teamId} AND member_id = ${memberId}`;
    await tx`UPDATE ministry_teams SET leader_id = NULL WHERE id = ${teamId} AND leader_id = ${memberId}`;
  });
  revalidatePath("/volunteers", "layout");
  done(`/volunteers/teams/${teamId}`, "Removed from the team");
}

const volunteerDetails = (form: FormData) => ({
  skills: str(form, "skills") || null,
  availability: str(form, "availability") || null,
  notes: str(form, "notes") || null,
});

/** Registers a member as a volunteer (or updates their details if they already are one). */
export async function registerVolunteer(back: string, form: FormData) {
  await requireUser();
  const memberId = Number(str(form, "member_id"));
  if (!memberId) fail(back, "Choose the member to register.");
  const v = volunteerDetails(form);
  await sql`
    INSERT INTO volunteers ${sql({ member_id: memberId, since: today(), ...v })}
    ON CONFLICT (member_id) DO UPDATE
      SET skills = EXCLUDED.skills, availability = EXCLUDED.availability, notes = EXCLUDED.notes, active = true`;
  revalidatePath("/", "layout");
  done(back, "Volunteer registered");
}

export async function updateVolunteer(memberId: number, form: FormData) {
  await requireUser();
  const active = form.get("active") === "on";
  await sql`UPDATE volunteers SET ${sql({ ...volunteerDetails(form), active })} WHERE member_id = ${memberId}`;
  revalidatePath("/", "layout");
  redirect(`/members/${memberId}?saved=Volunteer+details+saved#volunteering`);
}

/** Takes them off the register and every team; the record of when they served stays. */
export async function removeVolunteer(memberId: number) {
  await requireUser();
  await sql`DELETE FROM volunteers WHERE member_id = ${memberId}`;
  revalidatePath("/", "layout");
  redirect(`/members/${memberId}?saved=No+longer+a+volunteer#volunteering`);
}

/** Puts a team member on the rota, optionally on the same weekday for several weeks. */
export async function scheduleShift(teamId: number, form: FormData) {
  await requireUser();
  const back = `/volunteers/teams/${teamId}`;
  const memberId = Number(str(form, "member_id"));
  const servesOn = str(form, "serves_on");
  const weeks = Math.max(1, Math.min(12, Number(str(form, "weeks")) || 1));
  if (!memberId) fail(back, "Choose who is serving.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(servesOn)) fail(back, "Choose the date they serve.");
  const [member] = await sql<{ position: string | null }[]>`
    SELECT position FROM team_members WHERE team_id = ${teamId} AND member_id = ${memberId}`;
  if (!member) fail(back, "Add them to the team first.");

  const rows = Array.from({ length: weeks }, (_, i) => ({
    team_id: teamId,
    member_id: memberId,
    position: str(form, "position") || member.position,
    serves_on: addDays(servesOn, i * 7),
    start_time: optTime(form, "start_time"),
    // Only the first date belongs to the chosen event; repeats are ordinary weeks.
    event_id: i === 0 ? Number(str(form, "event_id")) || null : null,
    notes: str(form, "notes") || null,
  }));
  const added = await sql`INSERT INTO volunteer_shifts ${sql(rows)} ON CONFLICT DO NOTHING`;
  revalidatePath("/volunteers", "layout");
  const skipped = weeks - added.count;
  done(
    `${back}#rota`,
    `${added.count} ${added.count === 1 ? "date" : "dates"} added to the rota` +
      (skipped ? ` (${skipped} already on it)` : ""),
  );
}

/** Only our own pages are allowed as the place to come back to. */
const safeBack = (back: string) => (back.startsWith("/") && !back.startsWith("//") ? back : "/volunteers");

export async function setShiftStatus(id: number, status: ShiftStatus, back: string) {
  await requireUser();
  await sql`UPDATE volunteer_shifts SET status = ${status} WHERE id = ${id}`;
  revalidatePath("/volunteers", "layout");
  redirect(safeBack(back));
}

export async function deleteShift(id: number, back: string) {
  await requireUser();
  await sql`DELETE FROM volunteer_shifts WHERE id = ${id}`;
  revalidatePath("/volunteers", "layout");
  done(safeBack(back), "Removed from the rota");
}

/**
 * Sends reminders now to the given rota entries that haven't had one, by SMS or by email for those
 * without a phone. Uses the wording of the volunteer reminder follow-up when there is one.
 */
async function remind(ids: number[], sentBy: string) {
  const [rule] = await sql<{ subject: string | null; body: string }[]>`
    SELECT subject, body FROM follow_up_rules WHERE trigger = 'volunteer_reminder' ORDER BY active DESC, id LIMIT 1`;
  const text = rule ?? FOLLOW_UPS.volunteer_reminder;
  const { churchName } = await getSettings();
  const shifts = await sql<{ id: number; member_id: number; phone: string | null; email: string | null; serves_on: string; start_time: string | null; position: string | null; team: string }[]>`
    SELECT s.id, s.member_id, m.phone, m.email, s.serves_on, s.start_time, s.position, t.name AS team
    FROM volunteer_shifts s JOIN members m ON m.id = s.member_id JOIN ministry_teams t ON t.id = s.team_id
    WHERE s.id = ANY(${ids}::int[]) AND s.status = 'scheduled'`;
  let sent = 0;
  for (const s of shifts) {
    if (!s.phone && !s.email) continue;
    const vars = { church: churchName, ...shiftVars(s) };
    await queueMessage({
      channel: s.phone ? "sms" : "email",
      audience: `member:${s.member_id}`,
      subject: fill(text.subject ?? "", vars),
      body: fill(text.body, vars),
      kind: "reminder",
      createdBy: sentBy,
    });
    await sql`UPDATE volunteer_shifts SET reminded_at = now() WHERE id = ${s.id}`;
    sent++;
  }
  after(sendDueMessages);
  return { sent, unreachable: shifts.length - sent };
}

export async function remindShift(id: number, back: string) {
  const user = await requireUser();
  const { sent } = await remind([id], user.username);
  revalidatePath("/volunteers", "layout");
  if (!sent) fail(safeBack(back), "They have no phone number or email to send a reminder to.");
  done(safeBack(back), "Reminder sent");
}

/** Reminds everyone on the rota for a day who hasn't been reminded yet. */
export async function remindDay(date: string, back: string) {
  const user = await requireUser();
  const ids = await sql<{ id: number }[]>`
    SELECT id FROM volunteer_shifts WHERE serves_on = ${date} AND status = 'scheduled' AND reminded_at IS NULL`;
  const { sent, unreachable } = await remind(ids.map((r) => r.id), user.username);
  revalidatePath("/volunteers", "layout");
  done(
    safeBack(back),
    `${sent} ${sent === 1 ? "reminder" : "reminders"} sent` + (unreachable ? ` · ${unreachable} without a phone or email` : ""),
  );
}
