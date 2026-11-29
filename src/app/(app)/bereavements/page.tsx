import Link from "next/link";
import { sql, type BereavementStatus } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateLabel, money } from "@/lib/format";
import { btn, Card, CaseStatusBadge, Empty, Flash, PageHeader, Table, td, th } from "@/components/ui";

type Row = {
  id: number;
  deceased_name: string;
  relationship: string;
  date_of_death: string;
  member_id: number;
  full_name: string;
  status: BereavementStatus;
  paid_on: string | null;
  total: number;
  items: number;
};

export default async function BereavementsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireUser();
  const { saved } = await searchParams;
  const { currency } = await getSettings();
  const rows = await sql<Row[]>`
    SELECT b.id, b.deceased_name, b.relationship, b.date_of_death, b.member_id, m.full_name, b.status, b.paid_on,
      COALESCE(SUM(e.amount), 0) AS total, COUNT(e.id)::int AS items
    FROM bereavements b
    JOIN members m ON m.id = b.member_id
    LEFT JOIN expenses e ON e.bereavement_id = b.id
    GROUP BY b.id, m.full_name
    ORDER BY b.status = 'pending' DESC, b.date_of_death DESC`;
  const total = rows.reduce((s, r) => s + r.total, 0);
  const pending = rows.filter((r) => r.status === "pending").length;

  return (
    <>
      <PageHeader icon="bereavement" tone="violet"
        title="Bereavements"
        subtitle={`When a member loses a loved one — ${rows.length} case(s), ${money(total, currency)} spent in total`}
        actions={<Link href="/bereavements/new" className={btn}>Record bereavement</Link>}
      />
      <Flash saved={saved} />
      {pending > 0 && (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="font-semibold">{pending} report{pending > 1 ? "s" : ""} from members waiting for approval.</span>{" "}
          Open {pending > 1 ? "each one" : "it"} below to approve or reject.
        </div>
      )}
      <Card>
        {rows.length === 0 ? (
          <Empty href="/bereavements/new" cta="Record bereavement">No bereavement cases recorded.</Empty>
        ) : (
          <Table
            head={
              <tr>
                <th className={th}>Member</th>
                <th className={th}>Deceased</th>
                <th className={th}>Date of death</th>
                <th className={th}>Status</th>
                <th className={`${th} text-right`}>Expenses</th>
                <th className={`${th} text-right`}>Total cost</th>
              </tr>
            }
          >
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-stone-50">
                <td className={td}>
                  <Link href={`/members/${r.member_id}`} className="hover:underline">{r.full_name}</Link>
                </td>
                <td className={td}>
                  <Link href={`/bereavements/${r.id}`} className="font-medium text-indigo-800 hover:underline">{r.deceased_name}</Link>
                  <div className="text-xs text-stone-500">{r.relationship}</div>
                </td>
                <td className={td}>{dateLabel(r.date_of_death)}</td>
                <td className={td}>
                  <CaseStatusBadge status={r.status} />
                  {r.paid_on && <div className="mt-1 text-xs text-stone-500">{dateLabel(r.paid_on)}</div>}
                </td>
                <td className={`${td} text-right tabular-nums`}>{r.items}</td>
                <td className={`${td} text-right font-medium tabular-nums`}>{money(r.total, currency)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
