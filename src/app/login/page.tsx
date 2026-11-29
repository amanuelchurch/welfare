import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser, hasAnyUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { login } from "@/app/actions/auth";
import { btn, btnGhost, Flash, input, label } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await hasAnyUser())) redirect("/setup");
  if (await getUser()) redirect("/");
  const { error } = await searchParams;
  const { churchName } = await getSettings();
  // "Amanuel Welfare" already says it; "Grace Chapel" needs the word added.
  const fullName = /welfare/i.test(churchName) ? churchName : `${churchName} Welfare`;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      {/* Sign-in side */}
      <main className="flex min-h-screen flex-col bg-stone-50 px-4">
        <div className="flex flex-1 flex-col items-center justify-center py-10">
          <div className="mb-8 flex flex-col items-center text-center">
            <Badge />
            <div className="mt-3 text-2xl font-bold tracking-tight text-indigo-950">{fullName}</div>
          </div>

          <form action={login} className="w-full max-w-sm space-y-4 rounded-lg border border-stone-200 bg-white p-6 shadow-sm">
            <Flash error={error} />
            <div>
              <label className={label} htmlFor="username">Username</label>
              <input id="username" name="username" required autoFocus className={input} autoComplete="username" />
            </div>
            <div>
              <label className={label} htmlFor="password">Password</label>
              <input id="password" name="password" type="password" required className={input} autoComplete="current-password" />
            </div>
            <button className={`${btn} w-full py-2.5`}>Log in</button>
            <label className="flex items-center gap-2 text-sm text-stone-600">
              <input type="checkbox" name="remember" defaultChecked className="h-4 w-4 rounded border-stone-300 accent-indigo-700" />
              Remember me
            </label>
            <div className="flex flex-wrap items-start justify-between gap-2 border-t border-stone-100 pt-4 text-sm">
              <details className="group max-w-[14rem]">
                <summary className="cursor-pointer list-none text-indigo-700 hover:underline">Are you a member?</summary>
                <p className="mt-2 text-xs text-stone-500">
                  Members don&apos;t log in here. Scan the QR code from the welfare committee, or open the link they
                  texted you, and enter your PIN.
                </p>
              </details>
              <details className="group max-w-[14rem] text-right">
                <summary className="cursor-pointer list-none text-indigo-700 hover:underline">Forgot your password?</summary>
                <p className="mt-2 text-left text-xs text-stone-500">
                  Ask another administrator to add a new login for you under Settings → Administrators.
                </p>
              </details>
            </div>
          </form>

          <div className="mt-6 flex items-center gap-3 text-sm text-stone-600">
            Not a member yet?
            <Link href="/join" className={`${btnGhost} text-indigo-700`}>Join the welfare group</Link>
          </div>
        </div>
        <footer className="py-4 text-center text-xs text-stone-500">
          © {new Date().getFullYear()} {churchName}. For the welfare committee and members.
        </footer>
      </main>

      {/* Welcome side (wide screens only) */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-b from-sky-200 via-sky-100 to-indigo-100 lg:flex lg:flex-col">
        <div className="relative z-10 px-12 pt-12 xl:px-16">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-indigo-800">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-700 text-white">
              <HeartIcon className="h-4 w-4" />
            </span>
            {fullName}
          </div>
          <h1 className="mt-4 max-w-lg text-4xl font-light leading-tight tracking-tight text-indigo-950">
            Standing together in times of loss.
          </h1>
          <p className="mt-4 max-w-md text-lg text-indigo-900/80">
            Members give each month so no family faces a funeral alone. Contributions, support and every expense, kept
            in one place.
          </p>
          <Link
            href="/join"
            className="mt-8 inline-flex rounded-md border border-indigo-200 bg-white px-5 py-2.5 text-sm font-semibold uppercase tracking-wide text-indigo-800 shadow-sm hover:bg-indigo-50"
          >
            Join the welfare group
          </Link>
        </div>
        <Landscape />
      </aside>
    </div>
  );
}

function HeartIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12 21s-7.5-4.6-9.6-9.3C1 8.4 3 5 6.4 5c2 0 3.6 1.1 4.6 2.6h2C14 6.1 15.6 5 17.6 5 21 5 23 8.4 21.6 11.7 19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

/** Two hands holding a heart, on an indigo disc. */
function Badge() {
  return (
    <svg viewBox="0 0 96 96" className="h-24 w-24 drop-shadow-sm" aria-hidden>
      <circle cx="48" cy="48" r="46" className="fill-indigo-700" />
      <circle cx="48" cy="48" r="40" className="fill-none stroke-indigo-400" strokeWidth="1.5" />
      <path
        d="M48 58s-11-6.8-14.1-13.6C32 40 34.6 35 39.6 35c3 0 5.3 1.6 6.7 3.8h3.4c1.4-2.2 3.7-3.8 6.7-3.8 5 0 7.6 5 5.7 9.4C59 51.2 48 58 48 58z"
        className="fill-white"
      />
      <path
        d="M22 56c6 0 10 2 14 6l6 5c2 1.6 4 2.4 6 2.4M74 56c-6 0-10 2-14 6l-6 5c-2 1.6-4 2.4-6 2.4"
        className="fill-none stroke-sky-200"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Hills, a small church and a path, drawn for this page. */
function Landscape() {
  return (
    <svg viewBox="0 0 800 520" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[70%] w-full" aria-hidden>
      <circle cx="610" cy="120" r="46" fill="#fde68a" opacity="0.9" />
      <path d="M560 90q8-6 16 0q8-6 16 0" fill="none" stroke="#4338ca" strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
      <path d="M150 140q7-5 14 0q7-5 14 0" fill="none" stroke="#4338ca" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
      {/* far hills */}
      <path d="M0 300 C120 230 220 250 320 280 S520 220 640 250 S760 270 800 260 V520 H0Z" fill="#a5b4fc" opacity="0.55" />
      {/* church on the middle hill */}
      <path d="M0 360 C140 300 260 320 380 340 S600 300 800 330 V520 H0Z" fill="#818cf8" opacity="0.65" />
      <g transform="translate(470 248)">
        <rect x="0" y="40" width="70" height="52" fill="#eef2ff" />
        <path d="M-6 42 L35 14 L76 42Z" fill="#4338ca" />
        <rect x="26" y="-6" width="18" height="30" fill="#eef2ff" />
        <path d="M22 -4 L35 -18 L48 -4Z" fill="#4338ca" />
        <rect x="33.5" y="-38" width="3" height="22" fill="#4338ca" />
        <rect x="27" y="-31" width="16" height="3" fill="#4338ca" />
        <path d="M28 92 v-20 a7 7 0 0 1 14 0 v20Z" fill="#6366f1" />
        <rect x="8" y="54" width="10" height="14" rx="5" fill="#c7d2fe" />
        <rect x="52" y="54" width="10" height="14" rx="5" fill="#c7d2fe" />
      </g>
      {/* near hill and path */}
      <path d="M0 420 C160 370 330 390 470 410 S700 380 800 400 V520 H0Z" fill="#4f46e5" opacity="0.85" />
      <path d="M505 340 C500 380 430 400 420 440 S380 500 360 520 H420 C430 490 470 460 480 430 S515 380 512 340Z" fill="#e0e7ff" opacity="0.8" />
      {/* trees */}
      {[90, 130, 690, 730].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i < 2 ? 392 : 384})`}>
          <rect x="-2" y="18" width="4" height="14" fill="#312e81" />
          <circle cx="0" cy="10" r="14" fill="#3730a3" />
        </g>
      ))}
    </svg>
  );
}
