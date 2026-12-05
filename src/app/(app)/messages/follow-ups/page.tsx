import Link from "next/link";
import { sql, type FollowUpRule, type Message } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { FOLLOW_UPS, isTrigger, type FollowUpTrigger } from "@/lib/messaging";
import { deleteFollowUp, runFollowUpsNow, saveFollowUp } from "@/app/actions/messages";
import { ChannelBadge, dateTime, MessageStatusBadge } from "@/components/message-badges";
import { ConfirmButton } from "@/components/confirm-button";
import { btn, btnGhost, Card, Flash, input, label, PageHeader } from "@/components/ui";

const TRIGGERS = Object.entries(FOLLOW_UPS) as [FollowUpTrigger, (typeof FOLLOW_UPS)[FollowUpTrigger]][];

/** The fields of a follow-up rule; used to create one and to edit each existing one. */
function RuleFields({ rule }: { rule?: FollowUpRule }) {
  const t = rule && isTrigger(rule.trigger) ? FOLLOW_UPS[rule.trigger] : null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className={label}>When it goes out</label>
        <select name="trigger" required defaultValue={rule?.trigger ?? ""} className={input}>
          <option value="" disabled>Choose…</option>
          {TRIGGERS.map(([key, f]) => <option key={key} value={key}>{f.label}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Days / meetings</label>
        <input name="days" type="number" min="0" max="365" required defaultValue={rule?.days ?? 0} className={input} />
        <p className="mt-1 text-xs text-stone-500">{t ? t.daysLabel : "Days before or after; for missed cell meetings, how many in a row."}</p>
      </div>
      <div>
        <label className={label}>Send as</label>
        <select name="channel" defaultValue={rule?.channel ?? "sms"} className={input}>
          <option value="sms">SMS</option>
          <option value="email">Email</option>
        </select>
        <p className="mt-1 text-xs text-stone-500">Or the other way, for people without one.</p>
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Name</label>
        <input name="name" defaultValue={rule?.name ?? ""} className={input} placeholder="Leave empty to use the trigger's name" />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Email subject</label>
        <input name="subject" defaultValue={rule?.subject ?? ""} className={input} placeholder="Leave empty for the suggested subject" />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Message</label>
        <textarea name="body" rows={4} defaultValue={rule?.body ?? ""} className={input} placeholder="Leave empty for the suggested wording" />
        <p className="mt-1 text-xs text-stone-500">
          Always available: {"{first_name}"}, {"{name}"}, {"{church}"}{t?.fields ? `; for this trigger also ${t.fields}` : ""}.
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="active" defaultChecked={rule?.active ?? true} className="h-4 w-4 accent-indigo-700" />
        Turned on
      </label>
    </div>
  );
}

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const [rules, recent] = await Promise.all([
    sql<(FollowUpRule & { sent: number })[]>`
      SELECT r.*, (SELECT COUNT(*)::int FROM follow_up_log l WHERE l.rule_id = r.id) AS sent
      FROM follow_up_rules r ORDER BY r.active DESC, r.id`,
    sql<Message[]>`SELECT * FROM messages WHERE kind IN ('follow-up', 'reminder') ORDER BY created_at DESC LIMIT 15`,
  ]);

  return (
    <>
      <PageHeader
        icon="send"
        tone="indigo"
        eyebrow="Messages"
        title="Automatic follow-ups"
        subtitle="Messages the app sends by itself: welcomes, birthdays, reminders and more"
        actions={
          <>
            <Link href="/messages" className={btnGhost}>All messages</Link>
            {rules.some((r) => r.active) && <form action={runFollowUpsNow}><button className={btnGhost}>Run now</button></form>}
          </>
        }
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card title="Follow-ups" icon="send" tone="indigo" count={rules.length}>
            {rules.length === 0 ? (
              <p className="text-sm text-stone-500">None yet. Add one on the right; the suggested wording is filled in for you.</p>
            ) : (
              <ul className="-my-2 divide-y divide-stone-100">
                {rules.map((r) => (
                  <li key={r.id} className="py-3">
                    <details>
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-medium">
                            <ChannelBadge channel={r.channel} />
                            <span className={r.active ? "" : "text-stone-400 line-through"}>{r.name}</span>
                          </div>
                          <div className="text-xs text-stone-500">
                            {isTrigger(r.trigger) ? `${FOLLOW_UPS[r.trigger].daysLabel}: ${r.days}` : r.trigger} · sent {r.sent}{" "}
                            {r.sent === 1 ? "time" : "times"}
                          </div>
                          <p className="mt-1 truncate text-sm text-stone-600">{r.body}</p>
                        </div>
                        <span className="shrink-0 text-xs text-indigo-700">Edit</span>
                      </summary>
                      <form action={saveFollowUp.bind(null, r.id)} className="mt-3 rounded-md border border-stone-200 p-3">
                        <RuleFields rule={r} />
                        <div className="mt-3 flex items-center gap-4">
                          <button className={btn}>Save</button>
                          <ConfirmButton message={`Delete the follow-up "${r.name}"?`} formAction={deleteFollowUp.bind(null, r.id)}>
                            Delete
                          </ConfirmButton>
                        </div>
                      </form>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Recently sent" icon="clock" tone="sky" count={recent.length}>
            {recent.length === 0 ? (
              <p className="text-sm text-stone-500">Nothing has gone out yet.</p>
            ) : (
              <ul className="-my-1 divide-y divide-stone-100 text-sm">
                {recent.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <Link href={`/messages/${m.id}`} className="font-medium text-indigo-700 hover:underline">{m.audience_label}</Link>
                      <div className="truncate text-xs text-stone-500">{dateTime(m.created_at)} · {m.created_by?.replace(/^Follow-up: /, "")}</div>
                    </div>
                    <MessageStatusBadge status={m.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card title="Add a follow-up" icon="plus" tone="emerald">
            <form action={saveFollowUp.bind(null, null)}>
              <RuleFields />
              <button className={`${btn} mt-4`}>Add follow-up</button>
            </form>
            <div className="mt-4 space-y-1 border-t border-stone-100 pt-3 text-xs text-stone-500">
              <p>
                Follow-ups run each time someone opens the dashboard, and on a schedule if the cron job in the README is set
                up. Each person gets a follow-up once per occasion.
              </p>
              <p>A new follow-up only covers what happens from today on, so it won&apos;t message people about things long past.</p>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
