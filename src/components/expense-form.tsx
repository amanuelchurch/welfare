import { recordExpense } from "@/app/actions/expenses";
import { today } from "@/lib/format";
import { btn, input, label } from "./ui";

/** Pass `bereavementId` to attach every expense to one bereavement case; otherwise a member can be chosen. */
export function ExpenseForm({
  expenseTypes,
  members,
  bereavementId,
  back,
  done,
}: {
  expenseTypes: string[];
  members?: { id: number; full_name: string }[];
  bereavementId?: number;
  back: string;
  done?: string;
}) {
  return (
    <form action={recordExpense} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="back" value={back} />
      {done && <input type="hidden" name="done" value={done} />}
      {bereavementId && <input type="hidden" name="bereavement_id" value={bereavementId} />}
      <div>
        <label className={label}>Expense type *</label>
        <input name="expense_type" required list="expense-types" className={input} placeholder="Pick or type…" />
        <datalist id="expense-types">
          {expenseTypes.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </div>
      <div>
        <label className={label}>Cost *</label>
        <input name="amount" type="number" step="0.01" min="0.01" required className={input} />
      </div>
      <div>
        <label className={label}>Date *</label>
        <input name="spent_on" type="date" required defaultValue={today()} className={input} />
      </div>
      {members && (
        <div>
          <label className={label}>For member</label>
          <select name="member_id" defaultValue="" className={input}>
            <option value="">— General / not for a member —</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.full_name}</option>
            ))}
          </select>
        </div>
      )}
      <div className="sm:col-span-2">
        <label className={label}>Description</label>
        <input name="description" className={input} placeholder="e.g. supplier, receipt number, details" />
      </div>
      <div className="sm:col-span-2">
        <button className={btn}>Save expense</button>
      </div>
    </form>
  );
}
