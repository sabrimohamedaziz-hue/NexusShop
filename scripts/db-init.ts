import "dotenv/config";
import fs from "node:fs";
import { databasePath, getDb, queryOne } from "../src/lib/db";

getDb();
fs.mkdirSync(process.env.UPLOAD_DIR || "data/uploads", { recursive: true });
const count = queryOne<{ count: number }>(
  "SELECT COUNT(*) AS count FROM products WHERE is_archived = 0",
);
console.log(`Database ready at ${databasePath}`);
console.log(`Active products: ${count?.count ?? 0}`);
if (!process.env.APP_SECRET || process.env.APP_SECRET.length < 24) {
  console.warn("WARNING: APP_SECRET is missing or shorter than 24 characters. Encryption of digital deliveries requires a strong APP_SECRET.");
}
