import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser, hasAnyUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { login } from "@/app/actions/auth";
import { btn, Flash, input, label } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await hasAnyUser())) redirect("/setup");
  if (await getUser()) redirect("/");
  const { error } = await searchParams;
  const { churchName } = await getSettings();
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form action={login} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg">
        <div>
          <h1 className="text-xl font-bold">{churchName}</h1>
          <p className="mt-1 text-sm text-stone-500">Sign in to continue.</p>
        </div>
        <Flash error={error} />
        <div>
          <label className={label}>Username</label>
          <input name="username" required className={input} autoComplete="username" />
        </div>
        <div>
          <label className={label}>Password</label>
          <input name="password" type="password" required className={input} autoComplete="current-password" />
        </div>
        <button className={`${btn} w-full`}>Sign in</button>
        <p className="text-center text-sm text-stone-500">
          Not an admin? <Link href="/join" className="text-indigo-700 hover:underline">Register as a member</Link>
        </p>
      </form>
    </main>
  );
}
