import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { sql, type Message, type MessageRecipient } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { canSend, fill, firstName, sendDueMessages } from "@/lib/messaging";
import { cancelMessage, deleteMessage, markSent, retryFailed, sendMessageNow } from "@/app/actions/messages";
import { ChannelBadge, dateTime, MessageStatusBadge } from "@/components/message-badges";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { btn, btnGhost, Card, Flash, PageHeader, Table, td, th } from "@/components/ui";

const RECIPIENT = {
  pending: "text-stone-500",
  sent: "text-emerald-700",
  failed: "text-rose-700",
  skipped: "text-stone-400",
};

export default async function MessagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireUser();
  after(sendDueMessages);
  const id = Number((await params).id);
  const sp = await searchParams;
  const [[message], recipients, { churchName }] = await Promise.all([
    sql<Message[]>`SELECT * FROM messages WHERE id = ${id}`,
    sql<MessageRecipient[]>`
      SELECT * FROM message_recipients WHERE message_id = ${id}
      ORDER BY array_position(ARRAY['failed', 'pending', 'sent', 'skipped'], status), lower(name)`,
    getSettings(),
  ]);
  if (!message) notFound();

  const n = (s: MessageRecipient["status"]) => recipients.filter((r) => r.status === s).length;
  const personal = (name: string) => fill(message.body, { name, first_name: firstName(name), church: churchName });
  const manual = message.status === "manual";
  const toSend = recipients.filter((r) => r.status === "pending" && r.address);
  const subject = message.subject ? fill(message.subject, { church: churchName }) : "";
  // The same text for everyone, for pasting into a group message.
  const generic = fill(message.body, { name: "", first_name: "", church: churchName }).replace(/ ,/g, ",").replace(/\s{2,}/g, " ");

  return (
    <>
      <PageHeader
        icon="message"
        tone="indigo"
        eyebrow={message.kind === "message" ? "Message" : message.kind[0].toUpperCase() + message.kind.slice(1)}
        title={message.subject || `${message.channel === "sms" ? "SMS" : "Email"} to ${message.audience_label}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <ChannelBadge channel={message.channel} />
            to {message.audience_label} · {message.status === "scheduled" ? "goes out" : "created"} {dateTime(message.status === "scheduled" ? message.send_at : message.created_at)}
            {message.created_by && ` · by ${message.created_by}`}
          </span>
        }
        actions={
          <>
            {message.status === "scheduled" && (
              <>
                <form action={sendMessageNow.bind(null, id)}><button className={btnGhost}>Send now</button></form>
                <form action={cancelMessage.bind(null, id)}><button className={btnGhost}>Cancel</button></form>
              </>
            )}
            {n("failed") > 0 && message.status !== "sending" && (
              <form action={retryFailed.bind(null, id)}><button className={btnGhost}>Retry {n("failed")} failed</button></form>
            )}
            <Link href={`/messages/new?audience=${encodeURIComponent(message.audience)}&channel=${message.channel}`} className={btnGhost}>
              New message to them
            </Link>
          </>
        }
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <Card title="Message" icon="message" tone="indigo" actions={<MessageStatusBadge status={message.status} />}>
            {subject && <p className="mb-2 text-sm font-semibold">{subject}</p>}
            <p className="whitespace-pre-wrap rounded-md bg-stone-50 px-3 py-2 text-sm text-stone-800">{message.body}</p>
            {recipients.length > 0 && (
              <p className="mt-3 text-sm text-stone-600">
                {n("sent")} sent · {n("pending")} waiting · {n("failed")} failed · {n("skipped")} skipped
              </p>
            )}
            {message.status === "sending" && <p className="mt-2 text-sm text-indigo-700">Sending now. Refresh to see progress.</p>}
          </Card>

          {manual && (
            <Card title="Send it yourself" icon="send" tone="amber">
              <p className="text-sm text-stone-600">
                No {message.channel === "sms" ? "SMS" : "email"} service is set up, so send this from your own{" "}
                {message.channel === "sms" ? "phone (use the Send links on a phone)" : "email"}, then mark it as sent.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {message.channel === "email" && toSend.length > 0 && (
                  <a
                    className={btn}
                    href={`mailto:?bcc=${encodeURIComponent(toSend.map((r) => r.address).join(","))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(generic)}`}
                  >
                    Open in email
                  </a>
                )}
                <CopyButton
                  text={toSend.map((r) => r.address).join(message.channel === "sms" ? ", " : ",")}
                  className={btnGhost}
                  label={`Copy ${toSend.length} ${message.channel === "sms" ? "numbers" : "addresses"}`}
                />
                <CopyButton text={generic} className={btnGhost} label="Copy text" />
              </div>
              <form action={markSent.bind(null, id)} className="mt-4 border-t border-stone-100 pt-3">
                <ConfirmButton message="Mark this message as sent to everyone on the list?" className={btnGhost}>
                  I&apos;ve sent it
                </ConfirmButton>
              </form>
            </Card>
          )}

          {message.status !== "sending" && (
            <form action={deleteMessage.bind(null, id)}>
              <ConfirmButton message="Delete this message and its list of recipients?">Delete message</ConfirmButton>
            </form>
          )}
        </div>

        <div className="lg:col-span-7">
          <Card title="Recipients" icon="members" tone="indigo" count={recipients.length}>
            {recipients.length === 0 ? (
              <p className="text-sm text-stone-500">
                {message.status === "scheduled"
                  ? `The list is made when it goes out, so it includes whoever is in ${message.audience_label} then.`
                  : "No one to send to."}
              </p>
            ) : (
              <Table
                head={
                  <tr>
                    <th className={th}>Name</th>
                    <th className={th}>{message.channel === "sms" ? "Phone" : "Email"}</th>
                    <th className={th}>Status</th>
                  </tr>
                }
              >
                {recipients.map((r) => (
                  <tr key={r.id}>
                    <td className={td}>
                      {r.member_id ? <Link href={`/members/${r.member_id}`} className="hover:underline">{r.name}</Link> : r.name}
                    </td>
                    <td className={`${td} text-xs`}>
                      {r.address ?? "—"}
                      {manual && r.status === "pending" && r.address && message.channel === "sms" && (
                        <a href={`sms:${r.address.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(personal(r.name))}`} className="ml-2 font-medium text-indigo-700 hover:underline">
                          Send
                        </a>
                      )}
                    </td>
                    <td className={`${td} text-xs`}>
                      <span className={`font-medium capitalize ${RECIPIENT[r.status]}`}>{r.status}</span>
                      {r.error && <div className="text-stone-500">{r.error}</div>}
                    </td>
                  </tr>
                ))}
              </Table>
            )}
            {!canSend(message.channel) && !manual && message.status === "scheduled" && (
              <p className="mt-3 text-xs text-stone-500">When it&apos;s due, you&apos;ll be asked to send it by hand.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
