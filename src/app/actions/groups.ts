"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str, today } from "@/lib/format";
import { WEEKDAYS } from "@/lib/church";

const fail = (back: string, msg: string): never => redirect(`${back}?error=${encodeURIComponent(msg)}`);

function readGroup(form: FormData, back: string) {
  const g = {
    name: str(form, "name"),
    leader_id: Number(str(form, "leader_id")) || null,
    meeting_day: str(form, "meeting_day") || null,
    meeting_time: str(form, "meeting_time") || null,
    location: str(form, "location") || null,
    notes: str(form, "notes") || null,
  };
  if (!g.name) fail(back, "The group needs a name.");
  if (g.meeting_day && !WEEKDAYS.includes(g.meeting_day)) fail(back, "Choose the meeting day from the list.");
  if (g.meeting_time && !/^\d{2}:\d{2}$/.test(g.meeting_time)) fail(back, "Meeting time must look like 18:30.");
  return g;
}

async function nameTaken(name: string, exceptId = 0) {
  return (await sql`SELECT 1 FROM cell_groups WHERE lower(name) = lower(${name}) AND id != ${exceptId}`).length > 0;
}

/** The leader belongs to the group they lead, unless they're already in another one. */
async function placeLeader(groupId: number, leaderId: number | null) {
  if (leaderId) await sql`UPDATE members SET cell_group_id = ${groupId} WHERE id = ${leaderId} AND cell_group_id IS NULL`;
}

export async function createGroup(form: FormData) {
  await requireUser();
  const g = readGroup(form, "/groups/new");
  if (await nameTaken(g.name)) fail("/groups/new", `There is already a group called ${g.name}.`);
  const [created] = await sql<{ id: number }[]>`INSERT INTO cell_groups ${sql(g)} RETURNING id`;
  await placeLeader(created.id, g.leader_id);
  revalidatePath("/", "layout");
  redirect(`/groups/${created.id}?saved=Cell+group+created`);
}

export async function updateGroup(id: number, form: FormData) {
  await requireUser();
  const back = `/groups/${id}/edit`;
  const g = readGroup(form, back);
  if (await nameTaken(g.name, id)) fail(back, `There is already a group called ${g.name}.`);
  await sql`UPDATE cell_groups SET ${sql(g)} WHERE id = ${id}`;
  await placeLeader(id, g.leader_id);
  revalidatePath("/", "layout");
  redirect(`/groups/${id}?saved=Changes+saved`);
}

/** Its members stay on the register, just without a cell group. */
export async function deleteGroup(id: number) {
  await requireUser();
  await sql`DELETE FROM cell_groups WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect("/groups?saved=Cell+group+deleted");
}

/** Adds a member to the group, moving them out of any other group. */
export async function addGroupMember(id: number, form: FormData) {
  await requireUser();
  const memberId = Number(str(form, "member_id"));
  if (!memberId) fail(`/groups/${id}`, "Choose the member to add.");
  await sql`UPDATE members SET cell_group_id = ${id} WHERE id = ${memberId}`;
  revalidatePath("/", "layout");
  redirect(`/groups/${id}?saved=Member+added`);
}

export async function removeGroupMember(id: number, memberId: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    await tx`UPDATE members SET cell_group_id = NULL WHERE id = ${memberId} AND cell_group_id = ${id}`;
    await tx`UPDATE cell_groups SET leader_id = NULL WHERE id = ${id} AND leader_id = ${memberId}`;
  });
  revalidatePath("/", "layout");
  redirect(`/groups/${id}?saved=Member+removed+from+the+group`);
}

/** Saves who came to a meeting; saving the same date again replaces that meeting's register. */
export async function recordMeeting(id: number, form: FormData) {
  await requireUser();
  const back = `/groups/${id}`;
  const metOn = str(form, "met_on");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(metOn)) fail(back, "Choose the date of the meeting.");
  if (metOn > today()) fail(back, "The meeting date can't be in the future.");
  const present = form.getAll("present").map(Number).filter(Boolean);
  const notes = str(form, "notes") || null;
  await sql.begin(async (tx) => {
    const [meeting] = await tx<{ id: number }[]>`
      INSERT INTO cell_meetings (cell_group_id, met_on, notes) VALUES (${id}, ${metOn}, ${notes})
      ON CONFLICT (cell_group_id, met_on) DO UPDATE SET notes = EXCLUDED.notes
      RETURNING id`;
    await tx`DELETE FROM cell_attendance WHERE meeting_id = ${meeting.id}`;
    if (present.length) {
      await tx`
        INSERT INTO cell_attendance (meeting_id, member_id)
        SELECT ${meeting.id}, id FROM members WHERE id = ANY(${present}::int[])`;
    }
  });
  revalidatePath("/groups");
  redirect(`${back}?saved=${encodeURIComponent(`Attendance saved: ${present.length} present`)}#attendance`);
}

export async function deleteMeeting(id: number, meetingId: number) {
  await requireUser();
  await sql`DELETE FROM cell_meetings WHERE id = ${meetingId} AND cell_group_id = ${id}`;
  revalidatePath("/groups");
  redirect(`/groups/${id}?saved=Meeting+deleted#attendance`);
}
