"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str } from "@/lib/format";

export async function createBereavement(form: FormData) {
  await requireUser();
  const back = str(form, "back") || "/bereavements/new";
  const fail = (msg: string) => {
    const sep = back.includes("?") ? "&" : "?";
    redirect(`${back}${sep}error=${encodeURIComponent(msg)}`);
  };
  const b = {
    member_id: Number(str(form, "member_id")),
    deceased_name: str(form, "deceased_name"),
    relationship: str(form, "relationship"),
    date_of_death: str(form, "date_of_death"),
    notes: str(form, "notes") || null,
  };
  if (!(await sql`SELECT 1 FROM members WHERE id = ${b.member_id}`).length) fail("Choose the member.");
  if (!b.deceased_name) fail("Name of the deceased is required.");
  if (!b.relationship) fail("Relationship to the member is required.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date_of_death)) fail("Date of death is required.");

  const caseId = await sql.begin(async (tx) => {
    const [created] = await tx<{ id: number }[]>`INSERT INTO bereavements ${tx(b)} RETURNING id`;
    // When the member themself has died, mark them so they drop out of dues tracking.
    if (b.relationship.toLowerCase().startsWith("self")) {
      await tx`UPDATE members SET status = 'deceased' WHERE id = ${b.member_id}`;
    }
    return created.id;
  });
  revalidatePath("/", "layout");
  redirect(`/bereavements/${caseId}?saved=Case+recorded.+Now+add+the+expenses.`);
}

export async function deleteBereavement(id: number) {
  await requireUser();
  await sql`DELETE FROM bereavements WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect("/bereavements?saved=Case+deleted");
}
