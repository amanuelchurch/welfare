import Link from "next/link";
import { sql, type Member } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { currentPeriod, money, periodLabel } from "@/lib/format";
import { ExportLink, btn, btnGhost, Card, Empty, Flash, input, PageHeader, StatusBadge, Table, td, th } from "@/components/ui";

type Row = Member & { paid_this_month: number; total_paid: number };

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; saved?: string }>;
}) {
  await requireUser();
  const { q = "", status = "active", saved } = await searchParams;
  const { currency } = await getSettings();
  const period = currentPeriod();

  const search = `%${q}%`;
  const [rows, [{ n: pendingSignups }]] = await Promise.all([
    sql<Row[]>`
      SELECT m.*,
        COALESCE((SELECT SUM(amount) FROM payments p WHERE p.member_id = m.id AND p.period = ${period}), 0) AS paid_this_month,
        COALESCE((SELECT SUM(amount) FROM payments p WHERE p.member_id = m.id), 0) AS total_paid
      FROM members m
      WHERE true
        ${status !== "all" ? sql`AND m.status = ${status}` : sql``}
        ${q ? sql`AND (m.full_name ILIKE ${search} OR m.member_no ILIKE ${search} OR m.phone ILIKE ${search})` : sql``}
      ORDER BY lower(m.full_name)`,
    sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM signups`,
  ]);

  return (
    <>
      <PageHeader icon="members" tone="indigo"
        title="Members"
        subtitle={`${rows.length} shown`}
        actions={
          <>
            {pendingSignups > 0 && (
              <Link href="/members/signups" className={btnGhost}>
                Sign-ups waiting <span className="rounded-full bg-amber-100 px-2 text-xs font-semibold text-amber-800">{pendingSignups}</span>
              </Link>
            )}
            <ExportLink kind="members">Export CSV</ExportLink>
            <Link href="/members/new" className={btn}>Register member</Link>
          </>
        }
      />
      <Flash saved={saved} />
      <Card>
        <form className="mb-4 flex flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="Search name, number or phone" className={`${input} max-w-xs`} />
          <select name="status" defaultValue={status} className={`${input} max-w-[12rem]`}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="deceased">Deceased</option>
            <option value="all">All</option>
          </select>
          <button className={btnGhost}>Filter</button>
        </form>
        {rows.length === 0 ? (
          <Empty href="/members/new" cta="Register member">No members found.</Empty>
        ) : (
          <Table
            head={
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Phone</th>
                <th className={`${th} text-right`}>Monthly</th>
                <th className={th}>{periodLabel(period)}</th>
                <th className={`${th} text-right`}>Total paid</th>
                <th className={th}>Status</th>
              </tr>
            }
          >
            {rows.map((m) => {
              const due = m.status === "active" && m.monthly_dues > 0 && m.join_date.slice(0, 7) <= period;
              const paid = m.paid_this_month >= m.monthly_dues;
              return (
                <tr key={m.id} className="hover:bg-stone-50">
                  <td className={td}>
                    <Link href={`/members/${m.id}`} className="font-medium text-indigo-800 hover:underline">
                      {m.full_name}
                    </Link>
                    {m.member_no && <div className="text-xs text-stone-500">{m.member_no}</div>}
                  </td>
                  <td className={td}>{m.phone ?? "—"}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(m.monthly_dues, currency)}</td>
                  <td className={td}>
                    {!due ? (
                      <span className="text-stone-400">—</span>
                    ) : paid ? (
                      <span className="font-medium text-emerald-700">Paid</span>
                    ) : m.paid_this_month > 0 ? (
                      <span className="font-medium text-amber-700">Partial</span>
                    ) : (
                      <span className="font-medium text-rose-700">Unpaid</span>
                    )}
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{money(m.total_paid, currency)}</td>
                  <td className={td}><StatusBadge status={m.status} /></td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
