import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { baseUrl, qrSvg } from "@/lib/portal";
import { getStripe, stripeCurrency } from "@/lib/stripe";
import { canSend } from "@/lib/messaging";
import { saveSettings } from "@/app/actions/settings";
import { addAdmin, changePassword } from "@/app/actions/auth";
import { ExportLink, btn, btnGhost, Card, Flash, input, label, PageHeader } from "@/components/ui";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const s = await getSettings();
  const joinUrl = `${await baseUrl()}/join`;
  const joinQr = await qrSvg(joinUrl);
  const onlinePayments = !getStripe()
    ? "off: set STRIPE_SECRET_KEY on the server"
    : !(await stripeCurrency())
      ? "off: set the currency to a 3-letter code"
      : !process.env.STRIPE_WEBHOOK_SECRET
        ? "on, but set STRIPE_WEBHOOK_SECRET too so a payment is recorded even if the member closes the page early"
        : null;
  const admins = await sql<{ username: string }[]>`SELECT username FROM users ORDER BY username`;

  return (
    <>
      <PageHeader icon="settings" tone="slate" title="Settings" />
      <Flash error={sp.error} saved={sp.saved} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="General" icon="settings" tone="slate">
          <form action={saveSettings} className="space-y-4">
            <div>
              <label className={label}>Church / association name</label>
              <input name="churchName" defaultValue={s.churchName} className={input} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>Currency symbol</label>
                <input name="currency" defaultValue={s.currency} className={input} placeholder="e.g. USD, GBP, KES" />
                <p className="mt-1 text-xs text-stone-500">Use a 3-letter code (USD, GBP…) for online payments.</p>
              </div>
              <div>
                <label className={label}>Default monthly contribution</label>
                <input name="defaultDues" type="number" step="0.01" min="0" defaultValue={s.defaultDues} className={input} />
                <p className="mt-1 text-xs text-stone-500">Pre-filled for new members.</p>
              </div>
            </div>
            <div>
              <label className={label}>Member portal address</label>
              <input name="appUrl" defaultValue={s.appUrl} className={input} placeholder="e.g. https://welfare.example.org" />
              <p className="mt-1 text-xs text-stone-500">
                The public address members open on their phones; QR codes point here. Leave empty to use the address
                you&apos;re on now ({joinUrl.replace(/\/join$/, "")}).
              </p>
            </div>
            <div>
              <label className={label}>Country calling code</label>
              <input name="countryCode" defaultValue={s.countryCode} className={`${input} w-32`} placeholder="e.g. 251" inputMode="numeric" />
              <p className="mt-1 text-xs text-stone-500">
                Used to send WhatsApp messages to local numbers like 0911…; leave empty if members&apos; numbers start with +.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>Expense types (one per line)</label>
                <textarea name="expenseTypes" rows={10} defaultValue={s.expenseTypes.join("\n")} className={input} />
              </div>
              <div>
                <label className={label}>Relationships (one per line)</label>
                <textarea name="relationships" rows={10} defaultValue={s.relationships.join("\n")} className={input} />
              </div>
            </div>
            <button className={btn}>Save settings</button>
          </form>
        </Card>

        <div className="space-y-6">
          <Card title="Administrators" icon="members" tone="indigo">
            <ul className="mb-4 space-y-1 text-sm">
              {admins.map((a) => (
                <li key={a.username}>
                  {a.username}
                  {a.username === user.username && <span className="text-stone-400"> (you)</span>}
                </li>
              ))}
            </ul>
            <form action={addAdmin} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div>
                <label className={label}>Username</label>
                <input name="username" required className={input} autoComplete="off" />
              </div>
              <div>
                <label className={label}>Password</label>
                <input name="password" type="password" required minLength={6} className={input} autoComplete="new-password" />
              </div>
              <button className={btnGhost}>Add admin</button>
            </form>
          </Card>

          <Card title="Change your password" icon="member" tone="slate">
            <form action={changePassword} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div>
                <label className={label}>Current password</label>
                <input name="current" type="password" required className={input} autoComplete="current-password" />
              </div>
              <div>
                <label className={label}>New password</label>
                <input name="next" type="password" required minLength={6} className={input} autoComplete="new-password" />
              </div>
              <button className={btnGhost}>Change</button>
            </form>
          </Card>

          <Card title="Member sign-up & online payments" icon="qr" tone="cyan">
            <div className="flex flex-col gap-4 sm:flex-row">
              <div className="h-32 w-32 shrink-0 rounded-lg border border-stone-200 bg-white p-2 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: joinQr }} />
              <div className="min-w-0 space-y-3 text-sm text-stone-600">
                <p>
                  Print or share this code so people can register themselves. New sign-ups wait for approval under
                  Members.
                </p>
                <a href={joinUrl} target="_blank" className="block break-all text-indigo-700 hover:underline">{joinUrl}</a>
                <p>
                  Online card payments (Stripe):{" "}
                  {onlinePayments ? (
                    <span className="font-medium text-amber-700">{onlinePayments}</span>
                  ) : (
                    <span className="font-medium text-emerald-700">on</span>
                  )}
                </p>
              </div>
            </div>
          </Card>

          <Card title="Messaging" icon="message" tone="indigo">
            <ul className="space-y-1.5 text-sm text-stone-600">
              <li>
                SMS (Twilio):{" "}
                {canSend("sms") ? (
                  <span className="font-medium text-emerald-700">on</span>
                ) : (
                  <span className="font-medium text-amber-700">off: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM</span>
                )}
                {canSend("sms") && !s.countryCode && (
                  <span className="block text-xs text-amber-700">Set the country calling code above, or numbers without + can&apos;t be texted.</span>
                )}
              </li>
              <li>
                Email (Resend):{" "}
                {canSend("email") ? (
                  <span className="font-medium text-emerald-700">on</span>
                ) : (
                  <span className="font-medium text-amber-700">off: set RESEND_API_KEY and EMAIL_FROM</span>
                )}
              </li>
              <li>
                Scheduled sending:{" "}
                {process.env.CRON_SECRET ? (
                  <span className="font-medium text-emerald-700">cron secret set</span>
                ) : (
                  <span className="font-medium text-amber-700">set CRON_SECRET and call /api/cron every 15 minutes</span>
                )}
                <span className="block text-xs text-stone-500">
                  Without it, scheduled messages and follow-ups go out whenever an admin opens the dashboard or Messages.
                </span>
              </li>
            </ul>
            <p className="mt-3 text-xs text-stone-500">While a service is off, messages wait for you to send them from your own phone or email.</p>
          </Card>

          <Card title="Backup" icon="info" tone="sky">
            <p className="text-sm text-stone-600">
              Download your records as spreadsheets (CSV, opens in Excel). All data is also stored in the file{" "}
              <code className="rounded bg-stone-100 px-1">data/welfare.db</code> — copy that file to back everything up.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ExportLink kind="members">Members</ExportLink>
              <ExportLink kind="payments">Payments</ExportLink>
              <ExportLink kind="expenses">Expenses</ExportLink>
              <ExportLink kind="bereavements">Bereavements</ExportLink>
              <ExportLink kind="attendance">Cell attendance</ExportLink>
              <ExportLink kind="volunteers">Volunteers</ExportLink>
              <ExportLink kind="rota">Volunteer rota</ExportLink>
              <ExportLink kind="registrations">Event registrations</ExportLink>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
