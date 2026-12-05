import { requireUser } from "@/lib/auth";
import { dayOf } from "@/lib/format";
import { audienceChoices, canSend, resolveAudience } from "@/lib/messaging";
import { sendMessage } from "@/app/actions/messages";
import { MessageForm } from "@/components/message-form";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function NewMessagePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; audience?: string; channel?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const audiences = await audienceChoices();
  // Pages link here with ?audience=… (a team, an event, one member); add it if the list doesn't have it.
  const audience = sp.audience ?? "";
  if (audience && !audiences.some((g) => g.options.some((o) => o.value === audience))) {
    const resolved = await resolveAudience(audience);
    if (resolved) audiences.unshift({ group: "Selected", options: [{ value: audience, label: resolved.label }] });
  }
  const now = new Date();
  const minSendAt = `${dayOf(now)}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  return (
    <>
      <PageHeader icon="message" tone="indigo" eyebrow="Messages" title="New message" />
      <Flash error={sp.error} />
      <div className="max-w-2xl">
        <Card>
          <MessageForm
            action={sendMessage}
            audiences={audiences}
            audience={audience}
            channel={sp.channel === "email" ? "email" : "sms"}
            ready={{ sms: canSend("sms"), email: canSend("email") }}
            minSendAt={minSendAt}
          />
        </Card>
      </div>
    </>
  );
}
