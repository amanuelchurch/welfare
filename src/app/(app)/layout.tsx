import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { logout } from "@/app/actions/auth";
import { Badge } from "@/components/brand";
import { Icon } from "@/components/icons";
import { Menu, Nav } from "@/components/nav";

const QUICK = [
  { href: "/members/new", label: "Register member" },
  { href: "/payments/new", label: "Record payment" },
  { href: "/bereavements/new", label: "Record bereavement" },
  { href: "/expenses/new", label: "Record expense" },
  { href: "/events/new", label: "New event" },
  { href: "/volunteers/people", label: "Register volunteer" },
  { href: "/messages/new", label: "Send message" },
];

const menuItem = "block w-full px-4 py-2 text-left text-stone-700 hover:bg-indigo-50 hover:text-indigo-800";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const { churchName } = await getSettings();
  return (
    <div className="min-h-screen bg-[#eef1f6]">
      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-[84px] flex-col overflow-y-auto bg-indigo-950 pb-4 pt-3 lg:flex">
        <Link href="/" className="mb-4 flex justify-center" aria-label="Home">
          <Badge className="h-10 w-10" />
        </Link>
        <Nav variant="rail" />
      </aside>

      <div className="lg:pl-[84px]">
        <header className="no-print sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-stone-200 bg-white px-4 lg:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2 lg:hidden" aria-label="Home">
            <Badge className="h-8 w-8" />
          </Link>
          <span className="hidden max-w-[14rem] truncate font-semibold text-indigo-950 sm:block">{churchName}</span>

          <form action="/members" className="mx-auto w-full max-w-xl">
            <input type="hidden" name="status" value="all" />
            <label className="relative block">
              <span className="sr-only">Search members</span>
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                name="q"
                placeholder="Search members…"
                className="w-full rounded-full border border-stone-300 bg-white py-1.5 pl-9 pr-4 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </label>
          </form>

          <div className="flex shrink-0 items-center gap-3">
            <Menu label="Create new" button={<Icon name="plus" className="h-6 w-6 rounded-full bg-stone-600 p-1 text-white hover:bg-indigo-700" />}>
              <div className="px-4 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400">Create</div>
              {QUICK.map((q) => (
                <Link key={q.href} href={q.href} className={menuItem}>{q.label}</Link>
              ))}
            </Menu>
            <Link href="/settings" aria-label="Settings" className="hidden text-stone-600 hover:text-indigo-700 sm:block">
              <Icon name="settings" className="h-6 w-6" />
            </Link>
            <Menu
              label="Account"
              button={
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold uppercase text-indigo-800 ring-1 ring-indigo-200">
                  {user.username.slice(0, 2)}
                </span>
              }
            >
              <div className="border-b border-stone-100 px-4 py-2 text-xs text-stone-500">
                Signed in as <span className="font-medium text-stone-800">{user.username}</span>
              </div>
              <Link href="/settings" className={menuItem}>Settings</Link>
              <form action={logout}>
                <button className={`${menuItem} flex items-center gap-2`}>
                  <Icon name="logout" className="h-4 w-4" /> Sign out
                </button>
              </form>
            </Menu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-3 py-4 pb-24 sm:px-4 lg:px-6 lg:pb-8">{children}</main>
      </div>

      <div className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-indigo-950 px-1 pb-[env(safe-area-inset-bottom)] pt-1 lg:hidden">
        <Nav variant="bar" />
      </div>
    </div>
  );
}
