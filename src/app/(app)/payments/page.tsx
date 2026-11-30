import Link from "next/link";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { addMonths, currentPeriod, money, periodLabel } from "@/lib/format";
import { ExportLink, btn, btnGhost, Card, Empty, Flash, input, PageHeader, Stat, Table, td, th } from "@/components/ui";

type Row = { id: number; full_name: string; member_no: string | null; phone: string | null; monthly_dues: number; paid: number };

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; show?: string; saved?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentPeriod();
  const show = sp.show ?? "all";
  const { currency } = await getSettings();

  // Everyone in the welfare scheme who is active and had joined by that month, plus anyone else who paid for it.
  const rows = await sql<Row[]>`
    SELECT m.id, m.full_name, m.member_no, m.phone, m.monthly_dues,
      COALESCE((SELECT SUM(amount) FROM payments p WHERE p.member_id = m.id AND p.period = ${month}), 0) AS paid
    FROM members m
    WHERE (m.status = 'active' AND m.in_welfare AND substr(m.join_date, 1, 7) <= ${month})
       OR EXISTS (SELECT 1 FROM payments p WHERE p.member_id = m.id AND p.period = ${month})
    ORDER BY lower(m.full_name)`;

  const isPaid = (r: Row) => r.paid > 0 && r.paid >= r.monthly_dues;
  const paidCount = rows.filter(isPaid).length;
  const expected = rows.reduce((s, r) => s + r.monthly_dues, 0);
  const collected = rows.reduce((s, r) => s + r.paid, 0);
  const shown = rows.filter((r) => (show === "paid" ? isPaid(r) : show === "unpaid" ? !isPaid(r) : true));

  const tab = (value: string, text: string) => (
    <Link
      href={`?month=${month}&show=${value}`}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${show === value ? "bg-indigo-700 text-white" : "text-stone-600 hover:bg-stone-100"}`}
    >
      {text}
    </Link>
  );

  return (
    <>
      <PageHeader icon="payments" tone="emerald"
        title="Monthly payments"
        subtitle="Who has paid their contribution for each month"
        actions={
          <>
            <ExportLink kind="payments">Export CSV</ExportLink>
            <Link href="/payments/new" className={btn}>Record payment</Link>
          </>
        }
      />
      <Flash saved={sp.saved} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={`?month=${addMonths(month, -1)}&show=${show}`} className={btnGhost}>←</Link>
        <form className="flex gap-2">
          <input type="month" name="month" defaultValue={month} className={`${input} max-w-[12rem]`} />
          <input type="hidden" name="show" value={show} />
          <button className={btnGhost}>Go</button>
        </form>
        <Link href={`?month=${addMonths(month, 1)}&show=${show}`} className={btnGhost}>→</Link>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label={`Collected · ${periodLabel(month)}`} value={money(collected, currency)} hint={`of ${money(expected, currency)} expected`} />
        <Stat label="Paid in full" value={`${paidCount} / ${rows.length}`} tone="good" />
        <Stat label="Not paid" value={String(rows.length - paidCount)} tone={rows.length - paidCount > 0 ? "bad" : "good"} />
      </div>

      <Card>
        <div className="mb-4 flex gap-1">
          {tab("all", "All")}
          {tab("unpaid", "Not paid")}
          {tab("paid", "Paid")}
        </div>
        {shown.length === 0 ? (
          <Empty>Nobody to show for {periodLabel(month)}.</Empty>
        ) : (
          <Table
            head={
              <tr>
                <th className={th}>Member</th>
                <th className={th}>Phone</th>
                <th className={`${th} text-right`}>Expected</th>
                <th className={`${th} text-right`}>Paid</th>
                <th className={th}>Status</th>
                <th className={th}></th>
              </tr>
            }
          >
            {shown.map((r) => (
              <tr key={r.id} className="hover:bg-stone-50">
                <td className={td}>
                  <Link href={`/members/${r.id}`} className="font-medium text-indigo-800 hover:underline">{r.full_name}</Link>
                  {r.member_no && <div className="text-xs text-stone-500">{r.member_no}</div>}
                </td>
                <td className={td}>{r.phone ?? "—"}</td>
                <td className={`${td} text-right tabular-nums`}>{money(r.monthly_dues, currency)}</td>
                <td className={`${td} text-right tabular-nums`}>{money(r.paid, currency)}</td>
                <td className={td}>
                  {isPaid(r) ? (
                    <span className="font-medium text-emerald-700">Paid</span>
                  ) : r.paid > 0 ? (
                    <span className="font-medium text-amber-700">Partial</span>
                  ) : (
                    <span className="font-medium text-rose-700">Unpaid</span>
                  )}
                </td>
                <td className={`${td} text-right`}>
                  {!isPaid(r) && (
                    <Link href={`/members/${r.id}`} className="text-sm font-medium text-indigo-700 hover:underline">
                      Record
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
