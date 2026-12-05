import type { Channel, MessageStatus } from "@/lib/db";

const STATUS: Record<MessageStatus, { text: string; style: string }> = {
  scheduled: { text: "Scheduled", style: "bg-sky-50 text-sky-800 ring-sky-200" },
  sending: { text: "Sending…", style: "bg-indigo-50 text-indigo-700 ring-indigo-200" },
  sent: { text: "Sent", style: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  failed: { text: "Failed", style: "bg-rose-50 text-rose-700 ring-rose-200" },
  manual: { text: "Send by hand", style: "bg-amber-50 text-amber-800 ring-amber-200" },
  cancelled: { text: "Cancelled", style: "bg-stone-100 text-stone-600 ring-stone-200" },
};

export function MessageStatusBadge({ status }: { status: MessageStatus }) {
  const { text, style } = STATUS[status];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${style}`}>{text}</span>;
}

export function ChannelBadge({ channel }: { channel: Channel }) {
  return (
    <span className="inline-flex rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-stone-600">
      {channel === "sms" ? "SMS" : "Email"}
    </span>
  );
}

/** "4 Dec 2026, 09:30" on the server's clock, like the rest of the app's dates. */
export function dateTime(d: Date) {
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
