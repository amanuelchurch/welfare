import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PaymentForm } from "@/components/payment-form";
import { Card, Empty, Flash, PageHeader } from "@/components/ui";

export default async function NewPaymentPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireUser();
  const { error } = await searchParams;
  const members = await sql<{ id: number; full_name: string; member_no: string | null; monthly_dues: number }[]>`
    SELECT id, full_name, member_no, monthly_dues FROM members WHERE status != 'deceased' AND in_welfare ORDER BY lower(full_name)`;
  return (
    <>
      <PageHeader icon="payments" tone="emerald" eyebrow="Payments"
        title="Record payment"
        subtitle="Paying several months at once? Choose the first month and the number of months."
      />
      <Flash error={error} />
      <Card>
        {members.length === 0 ? (
          <Empty href="/members/new" cta="Register member">Register a member first.</Empty>
        ) : (
          <PaymentForm members={members} back="/payments/new" />
        )}
      </Card>
    </>
  );
}
