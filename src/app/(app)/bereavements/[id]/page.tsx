import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type Bereavement, type Expense } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateLabel, money } from "@/lib/format";
import { deleteExpense } from "@/app/actions/expenses";
import { deleteBereavement } from "@/app/actions/bereavements";
import { ConfirmButton } from "@/components/confirm-button";
import { ExpenseForm } from "@/components/expense-form";
import { PrintButton } from "@/components/print-button";
import { btnGhost, Card, Empty, Flash, PageHeader, Table, td, th } from "@/components/ui";

export default async function BereavementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const [[c], expenses, { currency, expenseTypes }] = await Promise.all([
    sql<(Bereavement & { full_name: string; phone: string | null })[]>`
      SELECT b.*, m.full_name, m.phone FROM bereavements b JOIN members m ON m.id = b.member_id WHERE b.id = ${id}`,
    sql<Expense[]>`SELECT * FROM expenses WHERE bereavement_id = ${id} ORDER BY spent_on, id`,
    getSettings(),
  ]);
  if (!c) notFound();
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const here = `/bereavements/${id}`;

  return (
    <>
      <PageHeader
        title={`Death of ${c.deceased_name}`}
        subtitle={
          <>
            {c.relationship} of{" "}
            <Link href={`/members/${c.member_id}`} className="font-medium text-indigo-700 hover:underline">{c.full_name}</Link>
            {" "}· died {dateLabel(c.date_of_death)}
          </>
        }
        actions={<PrintButton className={`${btnGhost} no-print`} />}
      />
      <Flash error={sp.error} saved={sp.saved} />
      {c.notes && <p className="mb-6 whitespace-pre-wrap rounded-lg bg-white p-4 text-sm text-stone-700 shadow-sm">{c.notes}</p>}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Card title="Expenses for this case" actions={<span className="font-semibold tabular-nums">{money(total, currency)}</span>}>
            {expenses.length === 0 ? (
              <Empty>No expenses yet. Add the first one using the form.</Empty>
            ) : (
              <Table
                head={
                  <tr>
                    <th className={th}>Expense type</th>
                    <th className={th}>Date</th>
                    <th className={`${th} text-right`}>Cost</th>
                    <th className={`${th} no-print`}></th>
                  </tr>
                }
              >
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className={td}>
                      <div className="font-medium">{e.expense_type}</div>
                      {e.description && <div className="text-xs text-stone-500">{e.description}</div>}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{dateLabel(e.spent_on)}</td>
                    <td className={`${td} text-right tabular-nums`}>{money(e.amount, currency)}</td>
                    <td className={`${td} no-print text-right`}>
                      <form action={deleteExpense.bind(null, e.id)}>
                        <ConfirmButton message={`Delete ${e.expense_type} (${money(e.amount, currency)})?`}>Delete</ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
                <tr className="bg-stone-50">
                  <td className={`${td} font-semibold`} colSpan={2}>Total</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{money(total, currency)}</td>
                  <td className="no-print"></td>
                </tr>
              </Table>
            )}
          </Card>
        </div>
        <div className="no-print lg:col-span-2">
          <Card title="Add expense">
            <ExpenseForm expenseTypes={expenseTypes} bereavementId={id} back={here} done={here} />
          </Card>
          <form action={deleteBereavement.bind(null, id)} className="mt-4 text-right">
            <ConfirmButton message={`Delete this case and its ${expenses.length} expense(s)?`}>Delete this case</ConfirmButton>
          </form>
        </div>
      </div>
    </>
  );
}
