"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { saveSetting } from "@/lib/settings";
import { num, str } from "@/lib/format";

export async function saveSettings(form: FormData) {
  await requireUser();
  const dues = num(form, "defaultDues");
  if (!(dues >= 0)) redirect("/settings?error=" + encodeURIComponent("Default contribution must be a number."));
  // Only the site address is kept, so a pasted page link like https://site/login still works.
  const appUrl = str(form, "appUrl").match(/^https?:\/\/[^\s/?#]+/)?.[0] ?? "";
  if (str(form, "appUrl") && !appUrl) {
    redirect("/settings?error=" + encodeURIComponent("The member portal address must start with http:// or https://"));
  }
  await saveSetting("churchName", str(form, "churchName") || "Church Welfare");
  await saveSetting("currency", str(form, "currency"));
  await saveSetting("defaultDues", String(dues));
  await saveSetting("expenseTypes", str(form, "expenseTypes"));
  await saveSetting("relationships", str(form, "relationships"));
  await saveSetting("appUrl", appUrl);
  await saveSetting("countryCode", str(form, "countryCode").replace(/\D/g, ""));
  revalidatePath("/", "layout");
  redirect("/settings?saved=Settings+saved");
}
