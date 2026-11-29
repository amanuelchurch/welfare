import { sql } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { today } from "@/lib/format";

const QUERIES: Record<string, string> = {
  members: `SELECT member_no, full_name, gender, phone, email, address, join_date, monthly_dues, status, notes
            FROM members ORDER BY lower(full_name)`,
  payments: `SELECT m.member_no, m.full_name, p.period AS month, p.amount, p.paid_on, p.method, p.reference, p.note
             FROM payments p JOIN members m ON m.id = p.member_id ORDER BY p.period, m.full_name`,
  expenses: `SELECT e.spent_on AS date, e.expense_type, e.amount, m.full_name AS member,
               b.deceased_name, b.relationship, e.description
             FROM expenses e LEFT JOIN members m ON m.id = e.member_id
             LEFT JOIN bereavements b ON b.id = e.bereavement_id ORDER BY e.spent_on`,
  bereavements: `SELECT m.full_name AS member, b.deceased_name, b.relationship, b.date_of_death, b.status,
                   COALESCE((SELECT SUM(amount) FROM expenses e WHERE e.bereavement_id = b.id), 0) AS total_cost,
                   b.paid_on, b.paid_amount, b.paid_note, b.notes
                 FROM bereavements b JOIN members m ON m.id = b.member_id ORDER BY b.date_of_death`,
};

function cell(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(_req: Request, ctx: { params: Promise<{ kind: string }> }) {
  if (!(await getUser())) return new Response("Unauthorized", { status: 401 });
  const { kind } = await ctx.params;
  const query = QUERIES[kind];
  if (!query) return new Response("Not found", { status: 404 });

  // Fixed queries from the list above; no user input reaches the SQL.
  const result = await sql.unsafe(query).values();
  const header = result.columns.map((c) => c.name);
  const rows = result as unknown as unknown[][];
  // Leading BOM so Excel reads UTF-8 names correctly.
  const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}-${today()}.csv"`,
    },
  });
}
