import Link from "next/link";
import { sql, type Announcement } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dateLabel, today } from "@/lib/format";
import { createAnnouncement, deleteAnnouncement } from "@/app/actions/messages";
import { ConfirmButton } from "@/components/confirm-button";
import { btn, btnGhost, Card, Flash, input, label, PageHeader } from "@/components/ui";

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const now = today();
  const announcements = await sql<Announcement[]>`SELECT * FROM announcements ORDER BY publish_on DESC, id DESC LIMIT 100`;
  const state = (a: Announcement) =>
    a.publish_on > now ? `Goes up ${dateLabel(a.publish_on)}` : a.expires_on && a.expires_on < now ? "Ended" : "Showing now";

  return (
    <>
      <PageHeader
        icon="megaphone"
        tone="indigo"
        eyebrow="Messages"
        title="Announcements"
        subtitle="Notices on every member's portal page, optionally sent by SMS or email too"
        actions={<Link href="/messages" className={btnGhost}>All messages</Link>}
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card title="New announcement" icon="megaphone" tone="emerald">
            <form action={createAnnouncement} className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={label}>Title</label>
                <input name="title" required className={input} placeholder="e.g. Christmas services" />
              </div>
              <div className="sm:col-span-2">
                <label className={label}>Announcement</label>
                <textarea name="body" required rows={5} className={input} />
              </div>
              <div>
                <label className={label}>Show from</label>
                <input name="publish_on" type="date" defaultValue={now} className={input} />
              </div>
              <div>
                <label className={label}>Until</label>
                <input name="expires_on" type="date" min={now} className={input} />
              </div>
              <div className="sm:col-span-2">
                <label className={label}>Also send it to all active members</label>
                <select name="send" defaultValue="" className={input}>
                  <option value="">No, just show it on the portal</option>
                  <option value="sms">By SMS</option>
                  <option value="email">By email</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <button className={btn}>Post announcement</button>
              </div>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card title="Announcements" icon="megaphone" tone="indigo" count={announcements.length}>
            {announcements.length === 0 ? (
              <p className="text-sm text-stone-500">Nothing posted yet.</p>
            ) : (
              <ul className="-my-2 divide-y divide-stone-100">
                {announcements.map((a) => (
                  <li key={a.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-medium">{a.title}</div>
                        <div className="text-xs text-stone-500">
                          {state(a)} · {dateLabel(a.publish_on)}{a.expires_on ? ` – ${dateLabel(a.expires_on)}` : ""}
                        </div>
                      </div>
                      <form action={deleteAnnouncement.bind(null, a.id)}>
                        <ConfirmButton message={`Remove "${a.title}" from the portal?`}>Remove</ConfirmButton>
                      </form>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">{a.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
