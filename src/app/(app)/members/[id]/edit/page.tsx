import { notFound } from "next/navigation";
import { sql, type Member } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { deleteMember, updateMember } from "@/app/actions/members";
import { MemberForm } from "@/components/member-form";
import { memberFormOptions } from "@/lib/church";
import { ConfirmButton } from "@/components/confirm-button";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function EditMemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireUser();
  const id = Number((await params).id);
  const { error } = await searchParams;
  const [member] = await sql<Member[]>`SELECT * FROM members WHERE id = ${id}`;
  if (!member) notFound();
  const [{ defaultDues }, options] = await Promise.all([getSettings(), memberFormOptions()]);
  return (
    <>
      <PageHeader icon="member" tone="indigo" eyebrow="Member" title={`Edit ${member.full_name}`} />
      <Flash error={error} />
      <Card>
        <MemberForm
          action={updateMember.bind(null, id)}
          member={member}
          defaultDues={defaultDues}
          {...options}
          cancelHref={`/members/${id}`}
        />
      </Card>
      <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
        <p className="font-semibold">Delete this member</p>
        <p className="mt-1">
          This permanently removes the member together with all their payments and bereavement cases. To keep the
          history, set the status to Inactive or Deceased instead.
        </p>
        <form action={deleteMember.bind(null, id)} className="mt-3">
          <ConfirmButton
            message={`Permanently delete ${member.full_name} and all their records?`}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Delete member
          </ConfirmButton>
        </form>
      </div>
    </>
  );
}
