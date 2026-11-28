// One-time copy of the old SQLite database (data/welfare.db) into the database at DATABASE_URL.
// Usage: npm run db:import-sqlite [path/to/welfare.db]   (run `npm run db:migrate` first)
//
// Refuses to run if the Postgres tables already contain data. Login sessions are not copied;
// admins and members simply sign in again.
import Database from "better-sqlite3";
import postgres from "postgres";

// Parents before children, so foreign keys are satisfied.
const TABLES = ["users", "settings", "members", "payments", "bereavements", "expenses", "signups", "online_payments"];
const TIMESTAMPS = new Set(["created_at", "pin_locked_until"]);
const WITH_IDS = ["users", "members", "payments", "bereavements", "expenses", "signups"];

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add your Supabase connection string to .env.local.");
  process.exit(1);
}
const file = process.argv[2] ?? "data/welfare.db";
const lite = new Database(file, { readonly: true, fileMustExist: true });
const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, onnotice: () => {} });

// SQLite stored UTC times as "YYYY-MM-DD HH:MM:SS".
const toTimestamp = (v) => (typeof v === "string" ? new Date(v.replace(" ", "T") + "Z") : v);
const liteTables = new Set(lite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name));

try {
  const counts = {};
  await sql.begin(async (tx) => {
    for (const table of TABLES) {
      const [{ n }] = await tx`SELECT COUNT(*)::int AS n FROM ${tx(table)}`;
      if (n > 0) throw new Error(`The "${table}" table in Postgres already has ${n} row(s); nothing was imported.`);
    }
    for (const table of TABLES) {
      if (!liteTables.has(table)) continue;
      const pgColumns = new Set(
        (await tx`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${table}`)
          .map((c) => c.column_name),
      );
      const rows = lite.prepare(`SELECT * FROM ${table}`).all().map((row) =>
        Object.fromEntries(
          Object.entries(row)
            .filter(([k]) => pgColumns.has(k))
            .map(([k, v]) => [k, TIMESTAMPS.has(k) ? toTimestamp(v) : v]),
        ),
      );
      for (let i = 0; i < rows.length; i += 500) await tx`INSERT INTO ${tx(table)} ${tx(rows.slice(i, i + 500))}`;
      counts[table] = rows.length;
    }
    // Continue numbering new rows after the imported ids.
    for (const table of WITH_IDS) {
      await tx`
        SELECT setval(pg_get_serial_sequence(${table}, 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL)
        FROM ${tx(table)}`;
    }
  });
  console.log(`Imported from ${file}:`, counts);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  lite.close();
  await sql.end();
}
