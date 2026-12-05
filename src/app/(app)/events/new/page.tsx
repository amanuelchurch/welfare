import { sql, type Facility } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { EVENT_KINDS } from "@/lib/church";
import { today } from "@/lib/format";
import { createEvent } from "@/app/actions/events";
import { EventForm } from "@/components/event-form";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ error?: string; date?: string }> }) {
  await requireUser();
  const { error, date } = await searchParams;
  const facilities = await sql<Facility[]>`SELECT * FROM facilities ORDER BY lower(name)`;
  return (
    <>
      <PageHeader icon="event" tone="cyan" eyebrow="Events" title="New event" />
      <Flash error={error} />
      <Card>
        <EventForm
          action={createEvent}
          kinds={EVENT_KINDS}
          facilities={facilities}
          defaultDate={/^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date! : today()}
          cancelHref="/events"
        />
      </Card>
    </>
  );
}
