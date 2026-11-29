import Link from "next/link";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateLabel, money } from "@/lib/format";
import { deleteExpense } from "@/app/actions/expenses";
import { ConfirmButton } from "@/components/confirm-button";
import { ExportLink, btn, btnGhost, Card, Empty, Flash, input, label, PageHeader, Table, td, th } from "@/components/ui";

type Row = {
  id: number;
  expense_type: string;
  amount: number;
  spent_on: string;
  description: string | null;
  member_id: number | null;
  full_name: string | null;
  bereavement_id: number | null;
  deceased_name: string | null;
  relationship: string | null;
};

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string; saved?: string }>;
}) {
  await requireUser();
  const { from = "", to = "", type = "", saved } = await searchParams;
  const { currency, expenseTypes } = await getSettings();

  const [rows, used] = await Promise.all([
    sql<Row[]>`
      SELECT e.*, m.full_name, b.deceased_name, b.relationship
      FROM expenses e
      LEFT JOIN members m ON m.id = e.member_id
      LEFT JOIN bereavements b ON b.id = e.bereavement_id
      WHERE true
        ${from ? sql`AND e.spent_on >= ${from}` : sql``}
        ${to ? sql`AND e.spent_on <= ${to}` : sql``}
        ${type ? sql`AND e.expense_type = ${type}` : sql``}
      ORDER BY e.spent_on DESC, e.id DESC`,
    sql<{ expense_type: string }[]>`SELECT DISTINCT expense_type FROM expenses`,
  ]);

  const total = rows.reduce((s, r) => s + r.amount, 0);
  const byType = new Map<string, number>();
  for (const r of rows) byType.set(r.expense_type, (byType.get(r.expense_type) ?? 0) + r.amount);
  const typeOptions = [...new Set([...expenseTypes, ...used.map((r) => r.expense_type)])].sort();

  return (
    <>
      <PageHeader icon="expenses" tone="amber"
        title="Expenses"
        subtitle="All money spent from the welfare fund"
        actions={
          <>
            <ExportLink kind="expenses">Export CSV</ExportLink>
            <Link href="/expenses/new" className={btn}>Record expense</Link>
          </>
        }
      />
      <Flash saved={saved} />

      <Card>
        <form className="mb-5 grid gap-3 sm:grid-cols-4 sm:items-end">
          <div>
            <label className={label}>From</label>
            <input type="date" name="from" defaultValue={from} className={input} />
          </div>
          <div>
            <label className={label}>To</label>
            <input type="date" name="to" defaultValue={to} className={input} />
          </div>
          <div>
            <label className={label}>Type</label>
            <select name="type" defaultValue={type} className={input}>
              <option value="">All types</option>
              {typeOptions.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button className={btnGhost}>Filter</button>
            {(from || to || type) && <Link href="/expenses" className="self-center text-sm text-stone-500 hover:underline">Clear</Link>}
          </div>
        </form>

        {byType.size > 0 && (
          <div className="mb-5 flex flex-wrap gap-2">
            <span className="rounded-full bg-indigo-700 px-3 py-1 text-sm font-semibold text-white">
              Total {money(total, currency)}
            </span>
            {[...byType].sort((a, b) => b[1] - a[1]).map(([t, v]) => (
              <span key={t} className="rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-700">
                {t}: <span className="font-medium tabular-nums">{money(v, currency)}</span>
              </span>
            ))}
          </div>
        )}

        {rows.length === 0 ? (
          <Empty href="/expenses/new" cta="Record expense">No expenses found.</Empty>
        ) : (
          <Table
            head={
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Type</th>
                <th className={th}>For</th>
                <th className={th}>Description</th>
                <th className={`${th} text-right`}>Cost</th>
                <th className={th}></th>
              </tr>
            }
          >
            {rows.map((e) => (
              <tr key={e.id} className="hover:bg-stone-50">
                <td className={`${td} whitespace-nowrap`}>{dateLabel(e.spent_on)}</td>
                <td className={`${td} font-medium`}>{e.expense_type}</td>
                <td className={td}>
                  {e.member_id ? (
                    <Link href={`/members/${e.member_id}`} className="hover:underline">{e.full_name}</Link>
                  ) : (
                    <span className="text-stone-400">General</span>
                  )}
                  {e.bereavement_id && (
                    <div className="text-xs">
                      <Link href={`/bereavements/${e.bereavement_id}`} className="text-violet-700 hover:underline">
                        Death of {e.deceased_name} ({e.relationship})
                      </Link>
                    </div>
                  )}
                </td>
                <td className={`${td} text-stone-600`}>{e.description ?? ""}</td>
                <td className={`${td} text-right tabular-nums`}>{money(e.amount, currency)}</td>
                <td className={`${td} text-right`}>
                  <form action={deleteExpense.bind(null, e.id)}>
                    <ConfirmButton message={`Delete this ${e.expense_type} expense of ${money(e.amount, currency)}?`}>Delete</ConfirmButton>
                  </form>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
