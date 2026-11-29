import Link from "next/link";
import { notFound } from "next/navigation";
import { sql, type Bereavement, type Expense } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { dateLabel, dayOf, money, today } from "@/lib/format";
import { baseUrl, bereavementMessage, shareLinks } from "@/lib/portal";
import { deleteExpense } from "@/app/actions/expenses";
import {
  approveBereavement,
  deleteBereavement,
  markBereavementPaid,
  rejectBereavement,
  undoBereavementPaid,
} from "@/app/actions/bereavements";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { ExpenseForm } from "@/components/expense-form";
import { PrintButton } from "@/components/print-button";
import { btn, btnGhost, Card, CaseStatusBadge, Empty, Flash, input, label, PageHeader, Table, td, th } from "@/components/ui";

type Case = Bereavement & { full_name: string; phone: string | null; portal_token: string };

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
    sql<Case[]>`
      SELECT b.*, m.full_name, m.phone, m.portal_token
      FROM bereavements b JOIN members m ON m.id = b.member_id WHERE b.id = ${id}`,
    sql<Expense[]>`SELECT * FROM expenses WHERE bereavement_id = ${id} ORDER BY spent_on, id`,
    getSettings(),
  ]);
  if (!c) notFound();
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const here = `/bereavements/${id}`;
  // Expenses can only change while the case is approved and not yet paid.
  const editable = c.status === "approved";

  const message = await bereavementMessage(c, c, `${await baseUrl()}/m/${c.portal_token}`);
  const share = message ? await shareLinks(c.phone, message) : null;

  return (
    <>
      <PageHeader icon="bereavement" tone="violet" eyebrow="Bereavement case"
        title={`Death of ${c.deceased_name}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <CaseStatusBadge status={c.status} />
            <span>
              {c.relationship} of{" "}
              <Link href={`/members/${c.member_id}`} className="font-medium text-indigo-700 hover:underline">{c.full_name}</Link>
              {" "}· died {dateLabel(c.date_of_death)}
            </span>
            {c.reported_by_member && <span>· reported by the member on {dateLabel(dayOf(c.created_at))}</span>}
          </span>
        }
        actions={<PrintButton className={`${btnGhost} no-print`} />}
      />
      <Flash error={sp.error} saved={sp.saved} />
      {c.notes && <p className="mb-6 whitespace-pre-wrap rounded-lg bg-white p-4 text-sm text-stone-700 shadow-sm">{c.notes}</p>}

      {c.status === "paid" && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
          <div className="text-lg font-semibold">Paid {money(c.paid_amount ?? 0, currency)} on {dateLabel(c.paid_on!)}</div>
          {c.paid_note && <p className="mt-1">{c.paid_note}</p>}
        </div>
      )}
      {c.status === "rejected" && (
        <div className="mb-6 rounded-xl border border-stone-200 bg-stone-50 p-5 text-sm text-stone-700">
          <div className="font-semibold">Not approved{c.decided_at && ` on ${dateLabel(dayOf(c.decided_at))}`}</div>
          {c.reject_reason && <p className="mt-1">Reason: {c.reject_reason}</p>}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Card title="Expenses for this case" icon="expenses" tone="amber" count={expenses.length} actions={<span className="font-semibold tabular-nums">{money(total, currency)}</span>}>
            {expenses.length === 0 ? (
              <Empty>
                {c.status === "pending"
                  ? "Approve the report first, then add the expenses."
                  : c.status === "rejected"
                    ? "This report was not approved."
                    : "No expenses yet. Add the first one using the form."}
              </Empty>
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
                      {editable && (
                        <form action={deleteExpense.bind(null, e.id)}>
                          <ConfirmButton message={`Delete ${e.expense_type} (${money(e.amount, currency)})?`}>Delete</ConfirmButton>
                        </form>
                      )}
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

        <div className="no-print space-y-6 lg:col-span-2">
          {c.status === "pending" && (
            <Card title="Waiting for your approval" icon="info" tone="amber">
              <p className="mb-4 text-sm text-stone-600">
                {c.full_name} reported this from their member page. Check the details, then approve or reject it.
              </p>
              <form action={approveBereavement.bind(null, id)}>
                <button className={`${btn} w-full`}>Approve</button>
              </form>
              <form action={rejectBereavement.bind(null, id)} className="mt-4 space-y-2 border-t border-stone-100 pt-4">
                <label className={label}>Reason for not approving (the member will see this)</label>
                <input name="reason" className={input} placeholder="Optional" />
                <ConfirmButton message="Reject this bereavement report?" className={`${btnGhost} w-full`}>Reject</ConfirmButton>
              </form>
            </Card>
          )}

          {message && share && (
            <Card title="Let the member know" icon="phone" tone="cyan">
              <div className="mb-2 flex flex-wrap gap-2">
                {share.sms ? (
                  <a href={share.sms} className={btn}>Send by SMS</a>
                ) : (
                  <span className="self-center text-xs text-stone-500">Add a phone number to send by SMS.</span>
                )}
                <a href={share.whatsapp} target="_blank" className={btnGhost}>Send by WhatsApp</a>
                <CopyButton text={message} className={btnGhost} />
              </div>
              <p className="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-700">{message}</p>
              <p className="mt-2 text-xs text-stone-500">The member also sees the status on their own page.</p>
            </Card>
          )}

          {editable && (
            <>
              <Card title="Add expense" icon="plus" tone="amber">
                <ExpenseForm expenseTypes={expenseTypes} bereavementId={id} back={here} done={here} />
              </Card>
              <Card title="Record payment to the family" icon="payments" tone="emerald">
                <form action={markBereavementPaid.bind(null, id)} className="space-y-3">
                  <p className="text-sm text-stone-600">
                    Total to record: <span className="font-semibold tabular-nums">{money(total, currency)}</span> (the
                    expenses above). Add all expenses before marking it paid.
                  </p>
                  <div>
                    <label className={label}>Date paid *</label>
                    <input name="paid_on" type="date" required defaultValue={today()} className={input} />
                  </div>
                  <div>
                    <label className={label}>Note</label>
                    <input name="paid_note" className={input} placeholder="e.g. Cash handed to the family, bank ref 1234" />
                  </div>
                  <button className={`${btn} w-full`}>Mark as paid</button>
                </form>
              </Card>
            </>
          )}

          {c.status === "paid" && (
            <form action={undoBereavementPaid.bind(null, id)} className="text-right">
              <ConfirmButton message="Remove the payment record? Use this only if it was marked paid by mistake.">
                Undo &ldquo;paid&rdquo; (marked by mistake)
              </ConfirmButton>
            </form>
          )}

          <form action={deleteBereavement.bind(null, id)} className="text-right">
            <ConfirmButton message={`Delete this case and its ${expenses.length} expense(s)?`}>Delete this case</ConfirmButton>
          </form>
        </div>
      </div>
    </>
  );
}
