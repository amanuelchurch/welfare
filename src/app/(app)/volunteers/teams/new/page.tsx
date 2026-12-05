import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { createTeam } from "@/app/actions/volunteers";
import { TeamForm } from "@/components/team-form";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function NewTeamPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireUser();
  const { error } = await searchParams;
  const members = await sql<{ id: number; full_name: string }[]>`
    SELECT id, full_name FROM members WHERE status = 'active' ORDER BY lower(full_name)`;
  return (
    <>
      <PageHeader icon="volunteer" tone="rose" eyebrow="Volunteers" title="New ministry team" />
      <Flash error={error} />
      <Card>
        <TeamForm action={createTeam} members={members} cancelHref="/volunteers" />
      </Card>
    </>
  );
}
