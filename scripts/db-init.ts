import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { closeDb, execSql, getDbLabel, queryOne } from "../src/lib/db";

async function main() {
  const schemaPath = path.join(process.cwd(), "db", "postgres", "001_schema.sql");
  const seedPath = path.join(process.cwd(), "db", "postgres", "002_seed.sql");

  await execSql(fs.readFileSync(schemaPath, "utf8"));
  await execSql(fs.readFileSync(seedPath, "utf8"));

  const count = await queryOne<{ count: number }>(
    "SELECT COUNT(*) AS count FROM products WHERE is_archived = 0",
  );
  console.log(`Database ready: ${getDbLabel()}`);
  console.log(`Active products: ${count?.count ?? 0}`);
  if (!process.env.APP_SECRET || process.env.APP_SECRET.length < 24) {
    console.warn(
      "WARNING: APP_SECRET is missing or shorter than 24 characters. Encryption of digital deliveries requires a strong APP_SECRET.",
    );
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(async () => {
    await closeDb();
  });
