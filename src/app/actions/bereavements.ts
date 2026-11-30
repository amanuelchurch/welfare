"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str } from "@/lib/format";

const isSelf = (relationship: string) => relationship.toLowerCase().startsWith("self");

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
  const [member] = await sql<{ in_welfare: boolean }[]>`SELECT in_welfare FROM members WHERE id = ${b.member_id}`;
  if (!member) fail("Choose the member.");
  if (!member.in_welfare) fail("This member isn't in the welfare scheme. Enrol them first on their member page.");
  if (!b.deceased_name) fail("Name of the deceased is required.");
  if (!b.relationship) fail("Relationship to the member is required.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date_of_death)) fail("Date of death is required.");

  const caseId = await sql.begin(async (tx) => {
    const [created] = await tx<{ id: number }[]>`INSERT INTO bereavements ${tx(b)} RETURNING id`;
    // When the member themself has died, mark them so they drop out of dues tracking.
    if (isSelf(b.relationship)) {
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

/** Approves a case a member reported from their portal. */
export async function approveBereavement(id: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    const [c] = await tx<{ member_id: number; relationship: string }[]>`
      UPDATE bereavements SET status = 'approved', decided_at = now(), reject_reason = NULL
      WHERE id = ${id} AND status = 'pending'
      RETURNING member_id, relationship`;
    if (c && isSelf(c.relationship)) {
      await tx`UPDATE members SET status = 'deceased' WHERE id = ${c.member_id}`;
    }
  });
  revalidatePath("/", "layout");
  redirect(`/bereavements/${id}?saved=` + encodeURIComponent("Approved. Send the member the approval message."));
}

export async function rejectBereavement(id: number, form: FormData) {
  await requireUser();
  await sql`
    UPDATE bereavements SET status = 'rejected', decided_at = now(), reject_reason = ${str(form, "reason") || null}
    WHERE id = ${id} AND status = 'pending'`;
  revalidatePath("/", "layout");
  redirect(`/bereavements/${id}?saved=` + encodeURIComponent("Report not approved. You can let the member know."));
}

/** Records that the support for an approved case has been paid out; the amount is the case's expenses. */
export async function markBereavementPaid(id: number, form: FormData) {
  await requireUser();
  const paidOn = str(form, "paid_on");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) {
    redirect(`/bereavements/${id}?error=` + encodeURIComponent("Choose the date it was paid."));
  }
  await sql`
    UPDATE bereavements SET status = 'paid', paid_on = ${paidOn}, paid_note = ${str(form, "paid_note") || null},
      paid_amount = (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE bereavement_id = ${id})
    WHERE id = ${id} AND status = 'approved'`;
  revalidatePath("/", "layout");
  redirect(`/bereavements/${id}?saved=` + encodeURIComponent("Marked as paid. You can let the member know."));
}

/** Undoes "paid" (e.g. marked by mistake), so expenses can be changed again. */
export async function undoBereavementPaid(id: number) {
  await requireUser();
  await sql`
    UPDATE bereavements SET status = 'approved', paid_on = NULL, paid_amount = NULL, paid_note = NULL
    WHERE id = ${id} AND status = 'paid'`;
  revalidatePath("/", "layout");
  redirect(`/bereavements/${id}?saved=Payment+record+removed`);
}
