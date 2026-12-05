"use client";

import { useState } from "react";
import type { Channel } from "@/lib/db";
import { btn, input, label } from "./ui";

type Choice = { group: string; options: { value: string; label: string }[] };

// One SMS holds 160 plain characters (70 with other alphabets or emoji); longer ones are sent in
// parts of 153 (67), each charged as a message.
function smsParts(text: string) {
  const plain = /^[\x20-\x7e\n\r£¥èéùìòÇØøÅåÄÖÑÜ§¿äöñüà€]*$/.test(text);
  const [one, part] = plain ? [160, 153] : [70, 67];
  return text.length <= one ? 1 : Math.ceil(text.length / part);
}

export function MessageForm({
  action,
  audiences,
  audience,
  channel: initialChannel,
  ready,
  minSendAt,
}: {
  action: (form: FormData) => Promise<void>;
  audiences: Choice[];
  audience: string;
  channel: Channel;
  /** Whether an SMS / email service is set up, so the button can say what will happen. */
  ready: Record<Channel, boolean>;
  minSendAt: string;
}) {
  const [channel, setChannel] = useState<Channel>(initialChannel);
  const [body, setBody] = useState("");
  const [later, setLater] = useState(false);
  const parts = smsParts(body);

  return (
    <form action={action} className="grid gap-4">
      <fieldset className="flex gap-4">
        <legend className={label}>Send as</legend>
        {(["sms", "email"] as const).map((c) => (
          <label key={c} className="flex items-center gap-2 text-sm">
            <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} className="h-4 w-4 accent-indigo-700" />
            {c === "sms" ? "SMS" : "Email"}
          </label>
        ))}
      </fieldset>

      <div>
        <label className={label} htmlFor="audience">To</label>
        <select id="audience" name="audience" required defaultValue={audience} className={input}>
          <option value="" disabled>Choose who it&apos;s for…</option>
          {audiences.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </optgroup>
          ))}
        </select>
        <p className="mt-1 text-xs text-stone-500">
          People without a {channel === "sms" ? "phone number" : "email address"} are skipped; a shared one gets a single message.
        </p>
      </div>

      {channel === "email" && (
        <div>
          <label className={label} htmlFor="subject">Subject</label>
          <input id="subject" name="subject" required className={input} />
        </div>
      )}

      <div>
        <label className={label} htmlFor="body">Message</label>
        <textarea id="body" name="body" required rows={channel === "sms" ? 5 : 10} value={body} onChange={(e) => setBody(e.target.value)} className={input} />
        <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs text-stone-500">
          <span>
            <code className="rounded bg-stone-100 px-1">{"{first_name}"}</code>, <code className="rounded bg-stone-100 px-1">{"{name}"}</code> and{" "}
            <code className="rounded bg-stone-100 px-1">{"{church}"}</code> are filled in for each person.
          </span>
          {channel === "sms" && (
            <span className={parts > 1 ? "font-medium text-amber-700" : ""}>
              {body.length} characters · {parts} SMS {parts > 1 ? "each" : ""}
            </span>
          )}
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className={label}>When</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="when" value="now" checked={!later} onChange={() => setLater(false)} className="h-4 w-4 accent-indigo-700" />
          Now
        </label>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          <input type="radio" name="when" value="later" checked={later} onChange={() => setLater(true)} className="h-4 w-4 accent-indigo-700" />
          Later, on
          <input
            name="send_at"
            type="datetime-local"
            min={minSendAt}
            required={later}
            disabled={!later}
            aria-label="Send on"
            className={`${input} w-auto py-1`}
          />
        </label>
      </fieldset>

      <div>
        <button className={btn}>{later ? "Schedule message" : ready[channel] ? "Send message" : "Prepare message"}</button>
        {!ready[channel] && (
          <p className="mt-2 text-xs text-stone-500">
            No {channel === "sms" ? "SMS" : "email"} service is set up, so you&apos;ll get the list of {channel === "sms" ? "numbers" : "addresses"} and the
            text to send from your own phone or email.
          </p>
        )}
      </div>
    </form>
  );
}
