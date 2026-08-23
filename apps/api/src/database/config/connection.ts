import { createClient } from "@libsql/client";
import { DATABASE_FILE_NAME } from "../../utils/env";
import { drizzle } from "drizzle-orm/libsql";

const client = createClient({ url: DATABASE_FILE_NAME });
export const db = drizzle({ client });

export default async function dbConnection() {
  try {
    // SQLite ignores foreign keys unless asked. The sessions -> users cascade
    // is what stops a deleted account leaving live refresh tokens behind.
    await db.run(`PRAGMA foreign_keys = ON`);
    await db.run(`SELECT 1`);
    console.log(`database connection successful.`);
  } catch (err) {
    console.error(`database connection failed`, err);
    process.exit(1);
  }
}
