"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { num, str } from "@/lib/format";

export async function recordExpense(form: FormData) {
  await requireUser();
  const back = str(form, "back") || "/expenses/new";
  const fail = (msg: string) => {
    const sep = back.includes("?") ? "&" : "?";
    redirect(`${back}${sep}error=${encodeURIComponent(msg)}`);
  };
  const bereavementId = Number(str(form, "bereavement_id")) || null;
  let memberId = Number(str(form, "member_id")) || null;
  const expense = {
    expense_type: str(form, "expense_type"),
    amount: num(form, "amount"),
    spent_on: str(form, "spent_on"),
    description: str(form, "description") || null,
  };
  if (!expense.expense_type) fail("Expense type is required.");
  if (!(expense.amount > 0)) fail("Cost must be greater than zero.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expense.spent_on)) fail("Date is required.");
  if (bereavementId) {
    const [b] = await sql<{ member_id: number; status: string }[]>`
      SELECT member_id, status FROM bereavements WHERE id = ${bereavementId}`;
    if (!b) fail("That bereavement case no longer exists.");
    if (b!.status !== "approved") fail("Expenses can only be added to an approved case that isn't marked paid yet.");
    memberId = b!.member_id;
  }

  await sql`INSERT INTO expenses ${sql({ ...expense, member_id: memberId, bereavement_id: bereavementId })}`;
  revalidatePath("/", "layout");
  const done = str(form, "done") || "/expenses";
  const sep = done.includes("?") ? "&" : "?";
  redirect(`${done}${sep}saved=Expense+recorded`);
}

export async function deleteExpense(id: number) {
  await requireUser();
  await sql`DELETE FROM expenses WHERE id = ${id}`;
  revalidatePath("/", "layout");
}
