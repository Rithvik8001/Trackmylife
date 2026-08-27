import {
  check,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { usersTable } from "./user";
import { InferInsertModel, InferSelectModel, sql } from "drizzle-orm";

export const dailyCheckinsTable = sqliteTable(
  `daily_checkins`,
  {
    checkinId: text(`checkin_id`)
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text(`user_id`)
      .notNull()
      .references(() => usersTable.userId, { onDelete: `cascade` }),
    entryDate: text(`entry_date`).notNull(),
    rating: integer(`rating`).notNull(),
    note: text(`note`),
    createdAt: integer(`created_at`, { mode: `timestamp` })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer(`updated_at`, { mode: `timestamp` })
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    uniqueIndex(`daily_checkins_user_entry_date_unique`).on(
      table.userId,
      table.entryDate,
    ),
    check(`daily_checkins_rating_range`, sql`${table.rating} BETWEEN 1 and 10`),
    check(
      `daily_checkins_entry_date_format`,
      sql`${table.entryDate} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`,
    ),
    check(
      `daily_checkins_note_length`,
      sql`${table.note} IS NULL OR length(${table.note}) <= 1000`,
    ),
  ],
);

export type DailyCheckin = InferSelectModel<typeof dailyCheckinsTable>;

export type NewDailyCheckin = InferInsertModel<typeof dailyCheckinsTable>;
