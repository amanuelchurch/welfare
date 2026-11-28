import "server-only";
import { sql, type Member } from "./db";
import { addMonths } from "./format";

/** Total paid by a member for each month (YYYY-MM). */
export async function paidByPeriod(memberId: number) {
  const rows = await sql<{ period: string; amount: number }[]>`
    SELECT period, SUM(amount) AS amount FROM payments WHERE member_id = ${memberId} GROUP BY period`;
  return new Map(rows.map((r) => [r.period, r.amount]));
}

/**
 * Months not fully paid, oldest first, from the month the member joined up to `until`,
 * with how much is still short for each. Only active members with a contribution owe anything.
 */
export function unpaidMonths(
  member: Pick<Member, "join_date" | "monthly_dues" | "status">,
  byPeriod: Map<string, number>,
  until: string,
) {
  const months: { period: string; short: number }[] = [];
  if (member.status !== "active" || member.monthly_dues <= 0) return months;
  for (let p = member.join_date.slice(0, 7); p <= until; p = addMonths(p, 1)) {
    const short = Math.round((member.monthly_dues - (byPeriod.get(p) ?? 0)) * 100) / 100;
    if (short > 0.004) months.push({ period: p, short });
  }
  return months;
}
