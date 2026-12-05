import { notFound } from "next/navigation";
import { sql, type MinistryTeam } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deleteTeam, updateTeam } from "@/app/actions/volunteers";
import { TeamForm } from "@/components/team-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function EditTeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const { error } = await searchParams;
  const [[team], members] = await Promise.all([
    sql<MinistryTeam[]>`SELECT * FROM ministry_teams WHERE id = ${id}`,
    sql<{ id: number; full_name: string }[]>`
      SELECT id, full_name FROM members WHERE status = 'active' ORDER BY lower(full_name)`,
  ]);
  if (!team) notFound();
  return (
    <>
      <PageHeader icon="volunteer" tone="rose" eyebrow="Ministry team" title={`Edit ${team.name}`} />
      <Flash error={error} />
      <Card>
        <TeamForm action={updateTeam.bind(null, id)} team={team} members={members} cancelHref={`/volunteers/teams/${id}`} />
      </Card>
      <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
        <p className="font-semibold">Delete this team</p>
        <p className="mt-1">The team and its rota are removed. Its volunteers stay on the volunteer register.</p>
        <form action={deleteTeam.bind(null, id)} className="mt-3">
          <ConfirmButton
            message={`Delete ${team.name} and its rota?`}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Delete team
          </ConfirmButton>
        </form>
      </div>
    </>
  );
}
