import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { WEEKDAYS } from "@/lib/church";
import { createGroup } from "@/app/actions/groups";
import { GroupForm } from "@/components/group-form";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function NewGroupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireUser();
  const { error } = await searchParams;
  const members = await sql<{ id: number; full_name: string }[]>`
    SELECT id, full_name FROM members WHERE status = 'active' ORDER BY lower(full_name)`;
  return (
    <>
      <PageHeader icon="groups" tone="amber" eyebrow="Cell groups" title="New cell group" />
      <Flash error={error} />
      <Card>
        <GroupForm action={createGroup} members={members} weekdays={WEEKDAYS} cancelHref="/groups" />
      </Card>
    </>
  );
}
