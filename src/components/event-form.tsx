import Link from "next/link";
import type { ChurchEvent, Facility } from "@/lib/db";
import { btn, btnGhost, input, label } from "./ui";

export function EventForm({
  action,
  event,
  kinds,
  facilities,
  defaultDate,
  cancelHref,
}: {
  action: (form: FormData) => Promise<void>;
  event?: ChurchEvent;
  kinds: string[];
  facilities: Facility[];
  defaultDate: string;
  cancelHref: string;
}) {
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="sm:col-span-2">
        <label className={label}>Title *</label>
        <input name="title" required defaultValue={event?.title} className={input} placeholder="e.g. Youth conference, Wedding of Abel & Sara" />
      </div>
      <div>
        <label className={label}>Kind *</label>
        <select name="kind" required defaultValue={event?.kind ?? kinds[0]} className={input}>
          {kinds.map((k) => <option key={k}>{k}</option>)}
        </select>
      </div>
      <div />
      <div>
        <label className={label}>Starts *</label>
        <input name="starts_on" type="date" required defaultValue={event?.starts_on ?? defaultDate} className={input} />
      </div>
      <div>
        <label className={label}>Ends</label>
        <input name="ends_on" type="date" defaultValue={event && event.ends_on !== event.starts_on ? event.ends_on : ""} className={input} />
        <p className="mt-1 text-xs text-stone-500">Leave empty for a one-day event.</p>
      </div>
      <div>
        <label className={label}>From</label>
        <input name="start_time" type="time" defaultValue={event?.start_time ?? ""} className={input} />
      </div>
      <div>
        <label className={label}>Until</label>
        <input name="end_time" type="time" defaultValue={event?.end_time ?? ""} className={input} />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Room</label>
        <select name="facility_id" defaultValue={event?.facility_id ?? ""} className={input}>
          <option value="">Not in one of our rooms</option>
          {facilities.map((f) => <option key={f.id} value={f.id}>{f.name}{f.capacity ? ` (seats ${f.capacity})` : ""}</option>)}
        </select>
        <p className="mt-1 text-xs text-stone-500">The room is checked so it can&apos;t be double-booked.</p>
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Other place</label>
        <input name="location" defaultValue={event?.location ?? ""} className={input} placeholder="Address, if it's somewhere else" />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Organiser / contact</label>
        <input name="contact_name" defaultValue={event?.contact_name ?? ""} className={input} placeholder="For a wedding, the couple" />
      </div>
      <div className="sm:col-span-2">
        <label className={label}>Contact phone</label>
        <input name="contact_phone" type="tel" defaultValue={event?.contact_phone ?? ""} className={input} />
      </div>
      <div className="sm:col-span-2 lg:col-span-4">
        <label className={label}>Description</label>
        <textarea name="description" rows={3} defaultValue={event?.description ?? ""} className={input} placeholder="Programme, speakers, what to bring…" />
      </div>
      <fieldset className="rounded-md border border-stone-200 p-4 sm:col-span-2 lg:col-span-4">
        <legend className="px-1 text-sm font-semibold text-stone-800">Registration</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="registration" defaultChecked={event?.registration ?? false} className="h-4 w-4 accent-indigo-700" />
          People register for this event (members from their portal, anyone else with the public link)
        </label>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={label}>Places</label>
            <input name="capacity" type="number" min="1" step="1" defaultValue={event?.capacity ?? ""} className={input} placeholder="No limit" />
          </div>
          <div>
            <label className={label}>Fee per person</label>
            <input name="fee" type="number" min="0" step="0.01" defaultValue={event?.fee || ""} className={input} placeholder="Free" />
          </div>
        </div>
      </fieldset>
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <button className={btn}>Save event</button>
        <Link href={cancelHref} className={btnGhost}>Cancel</Link>
      </div>
    </form>
  );
}
