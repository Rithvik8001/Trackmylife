import { InferInsertModel, InferSelectModel, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { metricDefinitionsTable } from "./metric-definitions";
import { usersTable } from "./user";

export const metricEntriesTable = sqliteTable(
  "metric_entries",
  {
    entryId: text("entry_id")
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.userId, { onDelete: "cascade" }),
    metricId: text("metric_id")
      .notNull()
      .references(() => metricDefinitionsTable.metricId, {
        onDelete: "cascade",
      }),
    entryDate: text("entry_date").notNull(),
    value: real("value").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("metric_entries_metric_entry_date_unique").on(
      table.metricId,
      table.entryDate,
    ),
    index("metric_entries_user_entry_date_idx").on(
      table.userId,
      table.entryDate,
    ),
    check(
      "metric_entries_entry_date_format",
      sql`${table.entryDate} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`,
    ),
  ],
);

export type MetricEntry = InferSelectModel<typeof metricEntriesTable>;
export type NewMetricEntry = InferInsertModel<typeof metricEntriesTable>;
