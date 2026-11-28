import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { logout } from "@/app/actions/auth";
import { Nav } from "@/components/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { churchName } = await getSettings();
  return (
    <div className="lg:flex lg:min-h-screen">
      <aside className="no-print bg-indigo-900 px-4 py-4 text-white lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:py-6">
        <div className="mb-3 flex items-center justify-between lg:mb-8 lg:block">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-indigo-300">Welfare</div>
            <div className="text-lg font-bold leading-tight">{churchName}</div>
          </div>
          <form action={logout} className="lg:hidden">
            <button className="text-sm text-indigo-200 hover:text-white">Sign out</button>
          </form>
        </div>
        <Nav />
        <div className="mt-8 hidden border-t border-white/10 pt-4 text-sm text-indigo-200 lg:block">
          Signed in as <span className="font-medium text-white">{user.username}</span>
          <form action={logout}>
            <button className="mt-1 text-indigo-200 underline hover:text-white">Sign out</button>
          </form>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
