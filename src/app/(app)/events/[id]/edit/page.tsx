import { notFound } from "next/navigation";
import { sql, type ChurchEvent, type Facility } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { EVENT_KINDS } from "@/lib/church";
import { deleteEvent, updateEvent } from "@/app/actions/events";
import { EventForm } from "@/components/event-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const { error } = await searchParams;
  const [[event], facilities] = await Promise.all([
    sql<ChurchEvent[]>`SELECT * FROM events WHERE id = ${id}`,
    sql<Facility[]>`SELECT * FROM facilities ORDER BY lower(name)`,
  ]);
  if (!event) notFound();
  // An old event keeps its kind even if the list changes.
  const kinds = EVENT_KINDS.includes(event.kind) ? EVENT_KINDS : [event.kind, ...EVENT_KINDS];
  return (
    <>
      <PageHeader icon="event" tone="cyan" eyebrow="Event" title={`Edit ${event.title}`} />
      <Flash error={error} />
      <Card>
        <EventForm
          action={updateEvent.bind(null, id)}
          event={event}
          kinds={kinds}
          facilities={facilities}
          defaultDate={event.starts_on}
          cancelHref={`/events/${id}`}
        />
      </Card>
      <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
        <p className="font-semibold">Delete this event</p>
        <p className="mt-1">The event, its registrations and payment records are removed.</p>
        <form action={deleteEvent.bind(null, id)} className="mt-3">
          <ConfirmButton
            message={`Delete ${event.title} and all its registrations?`}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Delete event
          </ConfirmButton>
        </form>
      </div>
    </>
  );
}
