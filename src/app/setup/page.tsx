import { redirect } from "next/navigation";
import { hasAnyUser } from "@/lib/auth";
import { setup } from "@/app/actions/auth";
import { btn, Flash, input, label } from "@/components/ui";

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await hasAnyUser()) redirect("/login");
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form action={setup} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg">
        <div>
          <h1 className="text-xl font-bold">Welcome</h1>
          <p className="mt-1 text-sm text-stone-500">Create the first administrator account.</p>
        </div>
        <Flash error={error} />
        <div>
          <label className={label}>Church / association name</label>
          <input name="churchName" className={input} placeholder="e.g. St. Mary's Welfare" />
        </div>
        <div>
          <label className={label}>Admin username</label>
          <input name="username" required className={input} autoComplete="username" />
        </div>
        <div>
          <label className={label}>Password (at least 6 characters)</label>
          <input name="password" type="password" required minLength={6} className={input} autoComplete="new-password" />
        </div>
        <button className={`${btn} w-full`}>Create account</button>
      </form>
    </main>
  );
}
