import { getSettings } from "@/lib/settings";
import { submitSignup } from "@/app/actions/portal";
import { btn, Flash, input, label } from "@/components/ui";

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
  const { error, done } = await searchParams;
  const { churchName } = await getSettings();
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <div className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{churchName}</div>
        {done ? (
          <>
            <h1 className="mt-1 text-xl font-bold">Thank you for registering</h1>
            <p className="mt-2 text-sm text-stone-600">
              The welfare admin will review your details. Once you&apos;re approved they&apos;ll give you your member
              number and QR code. Scan it and enter the PIN you just chose to see your contributions and pay.
            </p>
          </>
        ) : (
          <form action={submitSignup} className="space-y-4">
            <div>
              <h1 className="mt-1 text-xl font-bold">Join the welfare group</h1>
              <p className="mt-1 text-sm text-stone-500">An admin will approve your registration.</p>
            </div>
            <Flash error={error} />
            <div>
              <label className={label}>Full name *</label>
              <input name="full_name" required className={input} autoComplete="name" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>Phone *</label>
                <input name="phone" type="tel" required className={input} autoComplete="tel" />
              </div>
              <div>
                <label className={label}>Gender</label>
                <select name="gender" defaultValue="" className={input}>
                  <option value="">—</option>
                  <option>Male</option>
                  <option>Female</option>
                </select>
              </div>
            </div>
            <div>
              <label className={label}>Email</label>
              <input name="email" type="email" className={input} autoComplete="email" />
            </div>
            <div>
              <label className={label}>Address</label>
              <input name="address" className={input} autoComplete="street-address" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>Choose a PIN *</label>
                <input name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required placeholder="4–6 digits" autoComplete="new-password" className={input} />
              </div>
              <div>
                <label className={label}>Repeat PIN *</label>
                <input name="pin2" type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required autoComplete="new-password" className={input} />
              </div>
            </div>
            <p className="text-xs text-stone-500">You&apos;ll use this PIN to open your member page.</p>
            <button className={`${btn} w-full`}>Register</button>
          </form>
        )}
      </div>
    </main>
  );
}
