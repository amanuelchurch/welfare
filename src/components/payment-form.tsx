import { recordPayment } from "@/app/actions/payments";
import { currentPeriod, today } from "@/lib/format";
import { btn, input, label } from "./ui";

export const PAYMENT_METHODS = ["Cash", "Bank transfer", "Mobile money", "Cheque"];

/**
 * Pass `member` to record for one fixed member, or `members` to choose from a list.
 * `back` is where validation errors return to; `done` is where to go after saving.
 */
export function PaymentForm({
  member,
  members,
  period = currentPeriod(),
  back,
  done,
}: {
  member?: { id: number; monthly_dues: number };
  members?: { id: number; full_name: string; member_no: string | null; monthly_dues: number }[];
  period?: string;
  back: string;
  done?: string;
}) {
  return (
    <form action={recordPayment} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="back" value={back} />
      {done && <input type="hidden" name="done" value={done} />}
      {member ? (
        <input type="hidden" name="member_id" value={member.id} />
      ) : (
        <div className="sm:col-span-2">
          <label className={label}>Member *</label>
          <select name="member_id" required className={input} defaultValue="">
            <option value="" disabled>Choose a member…</option>
            {members?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
                {m.member_no ? ` (${m.member_no})` : ""} — {m.monthly_dues.toFixed(2)}/month
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label className={label}>For month *</label>
        <input name="period" type="month" required defaultValue={period} className={input} />
      </div>
      <div>
        <label className={label}>Number of months</label>
        <select name="months" defaultValue="1" className={input}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n === 1 ? "1 month" : `${n} months (consecutive)`}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={label}>Amount per month *</label>
        <input
          name="amount"
          type="number"
          step="0.01"
          min="0.01"
          required
          defaultValue={member?.monthly_dues || undefined}
          className={input}
        />
      </div>
      <div>
        <label className={label}>Date received *</label>
        <input name="paid_on" type="date" required defaultValue={today()} className={input} />
      </div>
      <div>
        <label className={label}>Method</label>
        <select name="method" className={input}>
          {PAYMENT_METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <div>
        <label className={label}>Receipt / reference no.</label>
        <input name="reference" className={input} />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Note</label>
        <input name="note" className={input} />
      </div>
      <div className="sm:col-span-2">
        <button className={btn}>Save payment</button>
      </div>
    </form>
  );
}
