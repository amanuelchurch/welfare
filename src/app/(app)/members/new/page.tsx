import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { today } from "@/lib/format";
import { createMember } from "@/app/actions/members";
import { MemberForm } from "@/components/member-form";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function NewMemberPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireUser();
  const { error } = await searchParams;
  const { defaultDues } = await getSettings();
  return (
    <>
      <PageHeader icon="member" tone="indigo" eyebrow="Members" title="Register member" />
      <Flash error={error} />
      <Card>
        <MemberForm action={createMember} member={{ join_date: today() }} defaultDues={defaultDues} cancelHref="/members" />
      </Card>
    </>
  );
}
