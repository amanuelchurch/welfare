import Link from "next/link";
import { after } from "next/server";
import { sql, type Message } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { canSend, sendDueMessages } from "@/lib/messaging";
import { ChannelBadge, dateTime, MessageStatusBadge } from "@/components/message-badges";
import { btn, btnGhost, Card, Empty, Flash, PageHeader, Table, td, th } from "@/components/ui";

type Row = Message & { sent: number; failed: number; total: number };

const TABS = [
  { key: "", label: "All" },
  { key: "scheduled", label: "Scheduled" },
  { key: "manual", label: "Send by hand" },
  { key: "failed", label: "Failed" },
] as const;

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ show?: string; saved?: string }> }) {
  await requireUser();
  // Anything whose time has come goes out after this page is sent.
  after(sendDueMessages);
  const sp = await searchParams;
  const show = TABS.find((t) => t.key === sp.show)?.key ?? "";
  const [rows, counts] = await Promise.all([
    sql<Row[]>`
      SELECT m.*,
        COUNT(r.id) FILTER (WHERE r.status = 'sent')::int AS sent,
        COUNT(r.id) FILTER (WHERE r.status = 'failed')::int AS failed,
        COUNT(r.id)::int AS total
      FROM messages m LEFT JOIN message_recipients r ON r.message_id = m.id
      ${show ? sql`WHERE m.status = ${show}` : sql``}
      GROUP BY m.id
      ORDER BY m.status = 'scheduled' DESC,
        CASE WHEN m.status = 'scheduled' THEN m.send_at END,
        COALESCE(m.sent_at, m.send_at) DESC
      LIMIT 200`,
    sql<{ status: string; n: number }[]>`SELECT status, COUNT(*)::int AS n FROM messages GROUP BY status`,
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?.n ?? 0;
  const setup = [!canSend("sms") && "SMS", !canSend("email") && "email"].filter(Boolean);

  return (
    <>
      <PageHeader
        icon="message"
        tone="indigo"
        title="Messages"
        subtitle="Bulk SMS and email to members, groups, teams and event guests"
        actions={
          <>
            <Link href="/messages/announcements" className={btnGhost}>Announcements</Link>
            <Link href="/messages/follow-ups" className={btnGhost}>Automatic follow-ups</Link>
            <Link href="/messages/new" className={btn}>New message</Link>
          </>
        }
      />
      <Flash saved={sp.saved} />

      {setup.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="font-semibold">Sending {setup.join(" and ")} isn&apos;t set up yet.</span> Messages are still prepared, then wait
          under <Link href="/messages?show=manual" className="underline">Send by hand</Link> with the list of people and the text to send from
          your own phone or email. To send automatically, add the keys described in the README and restart.
        </div>
      )}

      <div className="mb-3 flex flex-wrap gap-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key ? `?show=${t.key}` : "/messages"}
            className={`rounded-full px-3 py-1 text-sm ${show === t.key ? "bg-indigo-700 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-indigo-50"}`}
          >
            {t.label}
            {t.key && count(t.key) > 0 && <span className="ml-1 opacity-75">{count(t.key)}</span>}
          </Link>
        ))}
      </div>

      <Card>
        {rows.length === 0 ? (
          <Empty href="/messages/new" cta="Write a message">No messages {show ? "here" : "yet"}.</Empty>
        ) : (
          <Table
            head={
              <tr>
                <th className={th}>Message</th>
                <th className={th}>To</th>
                <th className={th}>When</th>
                <th className={th}>Status</th>
              </tr>
            }
          >
            {rows.map((m) => (
              <tr key={m.id} className="hover:bg-stone-50">
                <td className={`${td} max-w-md`}>
                  <Link href={`/messages/${m.id}`} className="flex items-center gap-2 font-medium text-indigo-700 hover:underline">
                    <ChannelBadge channel={m.channel} />
                    <span className="truncate">{m.subject || m.body}</span>
                  </Link>
                  {m.kind !== "message" && <div className="text-xs capitalize text-stone-500">{m.kind}{m.created_by?.startsWith("Follow-up") ? ` · ${m.created_by.slice(11)}` : ""}</div>}
                </td>
                <td className={td}>{m.audience_label}</td>
                <td className={`${td} whitespace-nowrap text-xs`}>{dateTime(m.sent_at ?? m.send_at)}</td>
                <td className={td}>
                  <MessageStatusBadge status={m.status} />
                  {m.total > 0 && m.status !== "manual" && (
                    <div className="mt-0.5 text-xs text-stone-500">
                      {m.sent} of {m.total} sent{m.failed > 0 && <span className="text-rose-700"> · {m.failed} failed</span>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
