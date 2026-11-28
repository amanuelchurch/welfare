"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addMonths, num, str } from "@/lib/format";

/** Records one payment row per month, so paying 3 months at once creates 3 rows. */
export async function recordPayment(form: FormData) {
  await requireUser();
  const back = str(form, "back") || "/payments/new";
  const memberId = Number(str(form, "member_id"));
  const startPeriod = str(form, "period");
  const months = Math.max(1, Math.min(24, Number(str(form, "months")) || 1));
  const amount = num(form, "amount");
  const paidOn = str(form, "paid_on");
  const fail = (msg: string) => {
    const sep = back.includes("?") ? "&" : "?";
    redirect(`${back}${sep}error=${encodeURIComponent(msg)}`);
  };

  if (!(await sql`SELECT 1 FROM members WHERE id = ${memberId}`).length) fail("Choose a member.");
  if (!/^\d{4}-\d{2}$/.test(startPeriod)) fail("Choose the month the payment is for.");
  if (!(amount > 0)) fail("Amount must be greater than zero.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) fail("Payment date is required.");

  const rows = Array.from({ length: months }, (_, i) => ({
    member_id: memberId,
    period: addMonths(startPeriod, i),
    amount,
    paid_on: paidOn,
    method: str(form, "method") || null,
    reference: str(form, "reference") || null,
    note: str(form, "note") || null,
  }));
  await sql`INSERT INTO payments ${sql(rows)}`;
  revalidatePath("/", "layout");
  const done = str(form, "done") || `/members/${memberId}`;
  const sep = done.includes("?") ? "&" : "?";
  redirect(`${done}${sep}saved=${encodeURIComponent(months > 1 ? `${months} monthly payments recorded` : "Payment recorded")}`);
}

export async function deletePayment(id: number) {
  await requireUser();
  await sql`DELETE FROM payments WHERE id = ${id}`;
  revalidatePath("/", "layout");
}
