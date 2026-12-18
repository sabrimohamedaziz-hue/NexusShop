import "dotenv/config";

console.error(
  "NEXUS SHOP now runs on Supabase PostgreSQL. Resetting tables automatically is disabled to prevent accidental data loss.\n" +
    "To reset a development database, use Supabase SQL Editor or create a fresh project/branch, then run `npm run db:init`.",
);
process.exit(1);
