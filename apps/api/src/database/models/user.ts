import { InferSelectModel, sql } from "drizzle-orm";
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const usersTable = sqliteTable(
  `users`,
  {
    userId: text(`user_id`)
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userName: text(`user_name`).notNull(),
    email: text(`email`).notNull(),
    password: text(`password`).notNull(),
    createdAt: integer(`created_at`, { mode: `timestamp` })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer(`updated_at`, { mode: `timestamp` })
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    // Indexed on the lowercased value so "Admin" cannot be registered
    // alongside "admin". A plain unique constraint is case-sensitive in SQLite,
    // which would let one user impersonate another by capitalisation.
    uniqueIndex(`users_user_name_unique`).on(sql`lower(${table.userName})`),
    uniqueIndex(`users_email_unique`).on(sql`lower(${table.email})`),
  ],
);

export type User = InferSelectModel<typeof usersTable>;
