// Creates or updates the tables in the database at DATABASE_URL from db/schema.sql.
// Usage: npm run db:migrate   (reads .env.local)
import fs from "node:fs";
import postgres from "postgres";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add your Supabase connection string to .env.local.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} });
try {
  await sql.unsafe(fs.readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8")).simple();
  const tables = await sql`
    SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`;
  console.log("Schema applied. Tables:", tables.map((t) => t.table_name).join(", "));
} finally {
  await sql.end();
}
