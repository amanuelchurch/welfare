import "server-only";
import { cache } from "react";
import { sql } from "./db";

export type Settings = {
  churchName: string;
  currency: string;
  defaultDues: number;
  expenseTypes: string[];
  relationships: string[];
  appUrl: string;
  countryCode: string;
};

const DEFAULTS: Record<string, string> = {
  churchName: "Church Welfare",
  currency: "",
  defaultDues: "0",
  // Public address members reach the app at (used in QR codes); empty means "the address you're using now".
  appUrl: "",
  // Dialling code (e.g. 251) to turn local numbers like 0911… into international ones for WhatsApp.
  countryCode: "",
  expenseTypes: [
    "Coffin",
    "Funeral service",
    "Transport",
    "Food & refreshments",
    "Tent & chairs",
    "Wreath & flowers",
    "Cash support to family",
    "Printing (programmes)",
    "Other",
  ].join("\n"),
  relationships: [
    "Self (member)",
    "Spouse",
    "Child",
    "Father",
    "Mother",
    "Brother",
    "Sister",
    "Father-in-law",
    "Mother-in-law",
    "Grandparent",
    "Other relative",
  ].join("\n"),
};

const lines = (v: string) =>
  v
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

/** Read once per request. */
export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await sql<{ key: string; value: string }[]>`SELECT key, value FROM settings`;
  const map = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  return {
    churchName: map.churchName,
    currency: map.currency,
    defaultDues: Number(map.defaultDues) || 0,
    expenseTypes: lines(map.expenseTypes),
    relationships: lines(map.relationships),
    appUrl: map.appUrl,
    countryCode: map.countryCode,
  };
});

/** "Grace Chapel" → "Grace Chapel Welfare"; a name that already says welfare is left as it is. */
export function welfareName(churchName: string) {
  return /welfare/i.test(churchName) ? churchName : `${churchName} Welfare`;
}

export async function saveSetting(key: keyof typeof DEFAULTS, value: string) {
  await sql`
    INSERT INTO settings (key, value) VALUES (${key}, ${value})
    ON CONFLICT (key) DO UPDATE SET value = excluded.value`;
}
