/**
 * Bundles all SQL files in supabase/migrations/ in chronological order into
 * supabase/full_migration_bundle.sql for one-shot execution in Supabase SQL Editor
 * or automated psql / Management API deployment.
 */
import fs from "node:fs";
import path from "node:path";

const migrationsDir = path.resolve("supabase/migrations");
const outPath = path.resolve("supabase/full_migration_bundle.sql");

const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

const parts = files.map((f) => {
  const body = fs.readFileSync(path.join(migrationsDir, f), "utf8");
  return `-- >>> BEGIN MIGRATION: ${f}\n${body}\n-- <<< END MIGRATION: ${f}\n`;
});

fs.writeFileSync(outPath, parts.join("\n"), "utf8");
console.log(`Bundled ${files.length} migrations -> ${outPath}`);
