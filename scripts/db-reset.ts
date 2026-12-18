import "dotenv/config";
import fs from "node:fs";
import path from "node:path";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to reset the database in production.");
  process.exit(1);
}
if (!process.argv.includes("--yes") && process.env.CONFIRM_DB_RESET !== "yes") {
  console.error(
    "This deletes all local store data. Re-run with --yes or CONFIRM_DB_RESET=yes.",
  );
  process.exit(1);
}

const base = path.resolve(process.cwd(), process.env.DATABASE_PATH || "data/nexus.db");
for (const suffix of ["", "-wal", "-shm"]) {
  const file = `${base}${suffix}`;
  if (fs.existsSync(file)) {
    fs.rmSync(file);
    console.log(`Deleted ${file}`);
  }
}
console.log("Database reset. Run npm run db:init to recreate it.");
