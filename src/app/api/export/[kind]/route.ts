import { sql } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { today } from "@/lib/format";

const QUERIES: Record<string, string> = {
  members: `SELECT m.member_no, m.full_name, m.gender, m.date_of_birth, m.marital_status, m.wedding_date, m.occupation,
              m.phone, m.email, m.address, m.emergency_name, m.emergency_phone,
              g.name AS cell_group, m.family_role, array_to_string(m.tags, ', ') AS tags,
              m.membership_date, m.baptism_date, m.previous_church,
              CASE WHEN m.in_welfare THEN 'yes' ELSE 'no' END AS welfare_scheme, m.join_date, m.monthly_dues,
              m.status, m.notes
            FROM members m LEFT JOIN cell_groups g ON g.id = m.cell_group_id ORDER BY lower(m.full_name)`,
  attendance: `SELECT g.name AS cell_group, c.met_on AS date, m.full_name AS member, c.notes
               FROM cell_attendance a JOIN cell_meetings c ON c.id = a.meeting_id
               JOIN cell_groups g ON g.id = c.cell_group_id JOIN members m ON m.id = a.member_id
               ORDER BY c.met_on, g.name, m.full_name`,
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
  volunteers: `SELECT m.full_name, m.phone, m.email, v.since, CASE WHEN v.active THEN 'yes' ELSE 'no' END AS active,
                 (SELECT string_agg(t.name || COALESCE(' (' || tm.position || ')', ''), ', ' ORDER BY t.name)
                  FROM team_members tm JOIN ministry_teams t ON t.id = tm.team_id WHERE tm.member_id = v.member_id) AS teams,
                 v.skills, v.availability,
                 (SELECT COUNT(*) FROM volunteer_shifts s WHERE s.member_id = v.member_id AND s.status = 'served') AS times_served,
                 (SELECT COUNT(*) FROM volunteer_shifts s WHERE s.member_id = v.member_id AND s.status = 'absent') AS times_absent,
                 v.notes
               FROM volunteers v JOIN members m ON m.id = v.member_id ORDER BY lower(m.full_name)`,
  rota: `SELECT s.serves_on AS date, s.start_time AS time, t.name AS team, s.position, m.full_name AS volunteer,
           m.phone, e.title AS event, s.status
         FROM volunteer_shifts s JOIN members m ON m.id = s.member_id JOIN ministry_teams t ON t.id = s.team_id
         LEFT JOIN events e ON e.id = s.event_id ORDER BY s.serves_on, t.name, m.full_name`,
  registrations: `SELECT e.starts_on AS event_date, e.title AS event, r.full_name AS name,
                    CASE WHEN r.member_id IS NULL THEN 'guest' ELSE 'member' END AS type,
                    COALESCE(r.phone, m.phone) AS phone, COALESCE(r.email, m.email) AS email, r.people,
                    r.amount_due, r.amount_paid, r.paid_on, r.payment_method,
                    CASE WHEN r.attended THEN 'yes' ELSE 'no' END AS attended, r.source
                  FROM event_registrations r JOIN events e ON e.id = r.event_id LEFT JOIN members m ON m.id = r.member_id
                  ORDER BY e.starts_on, e.title, lower(r.full_name)`,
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
