import Link from "next/link";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { ExpenseForm } from "@/components/expense-form";
import { Card, Flash, PageHeader } from "@/components/ui";

export default async function NewExpensePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireUser();
  const { error } = await searchParams;
  const { expenseTypes } = await getSettings();
  const members = await sql<{ id: number; full_name: string }[]>`
    SELECT id, full_name FROM members ORDER BY lower(full_name)`;
  return (
    <>
      <PageHeader icon="expenses" tone="amber" eyebrow="Expenses"
        title="Record expense"
        subtitle={
          <>
            For costs after a death in a member&apos;s family, it&apos;s best to{" "}
            <Link href="/bereavements/new" className="text-indigo-700 underline">open a bereavement case</Link> and add the
            expenses there, so they are grouped together.
          </>
        }
      />
      <Flash error={error} />
      <Card>
        <ExpenseForm expenseTypes={expenseTypes} members={members} back="/expenses/new" />
      </Card>
    </>
  );
}
