import { notFound } from "next/navigation";
import { sql, type CellGroup } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { WEEKDAYS } from "@/lib/church";
import { deleteGroup, updateGroup } from "@/app/actions/groups";
import { GroupForm } from "@/components/group-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function EditGroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const { error } = await searchParams;
  const [[group], members] = await Promise.all([
    sql<CellGroup[]>`SELECT * FROM cell_groups WHERE id = ${id}`,
    sql<{ id: number; full_name: string }[]>`
      SELECT id, full_name FROM members WHERE status = 'active' ORDER BY lower(full_name)`,
  ]);
  if (!group) notFound();
  return (
    <>
      <PageHeader icon="groups" tone="amber" eyebrow="Cell group" title={`Edit ${group.name}`} />
      <Flash error={error} />
      <Card>
        <GroupForm action={updateGroup.bind(null, id)} group={group} members={members} weekdays={WEEKDAYS} cancelHref={`/groups/${id}`} />
      </Card>
      <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
        <p className="font-semibold">Delete this group</p>
        <p className="mt-1">The group and its attendance records are removed. Its members stay on the register without a cell group.</p>
        <form action={deleteGroup.bind(null, id)} className="mt-3">
          <ConfirmButton
            message={`Delete ${group.name} and its attendance records?`}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Delete group
          </ConfirmButton>
        </form>
      </div>
    </>
  );
}
