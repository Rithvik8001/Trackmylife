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
import {
  METRIC_CATEGORIES,
  METRIC_VALUE_TYPES,
} from "../../domain/metric-templates";
import { usersTable } from "./user";

export const metricDefinitionsTable = sqliteTable(
  "metric_definitions",
  {
    metricId: text("metric_id")
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.userId, { onDelete: "cascade" }),
    templateKey: text("template_key"),
    templateVersion: integer("template_version"),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    category: text("category", { enum: METRIC_CATEGORIES }).notNull(),
    valueType: text("value_type", { enum: METRIC_VALUE_TYPES }).notNull(),
    unit: text("unit"),
    minimumValue: real("minimum_value"),
    maximumValue: real("maximum_value"),
    decimalPlaces: integer("decimal_places").notNull(),
    archivedAt: integer("archived_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("metric_definitions_user_name_unique").on(
      table.userId,
      table.normalizedName,
    ),
    uniqueIndex("metric_definitions_user_template_unique").on(
      table.userId,
      table.templateKey,
    ),
    index("metric_definitions_user_active_created_idx").on(
      table.userId,
      table.archivedAt,
      table.createdAt,
      table.metricId,
    ),
    check(
      "metric_definitions_template_provenance",
      sql`(${table.templateKey} IS NULL AND ${table.templateVersion} IS NULL AND ${table.category} = 'custom') OR (${table.templateKey} IS NOT NULL AND ${table.templateVersion} > 0 AND ${table.category} <> 'custom')`,
    ),
    check(
      "metric_definitions_name_length",
      sql`length(${table.name}) BETWEEN 1 AND 80 AND length(${table.normalizedName}) BETWEEN 1 AND 80`,
    ),
    check(
      "metric_definitions_unit_length",
      sql`${table.unit} IS NULL OR length(${table.unit}) BETWEEN 1 AND 24`,
    ),
    check(
      "metric_definitions_template_key_length",
      sql`${table.templateKey} IS NULL OR length(${table.templateKey}) BETWEEN 1 AND 64`,
    ),
    check(
      "metric_definitions_category",
      sql`${table.category} IN ('activity', 'recovery', 'nutrition', 'wellness', 'digital_wellbeing', 'productivity', 'lifestyle', 'custom')`,
    ),
    check(
      "metric_definitions_value_type",
      sql`${table.valueType} IN ('count', 'decimal', 'duration', 'scale')`,
    ),
    check(
      "metric_definitions_bound_order",
      sql`${table.minimumValue} IS NULL OR ${table.maximumValue} IS NULL OR ${table.minimumValue} < ${table.maximumValue}`,
    ),
    check(
      "metric_definitions_decimal_places",
      sql`${table.decimalPlaces} BETWEEN 0 AND 3 AND (${table.valueType} = 'decimal' OR ${table.decimalPlaces} = 0)`,
    ),
    check(
      "metric_definitions_type_configuration",
      sql`(${table.valueType} = 'count' AND (${table.minimumValue} IS NULL OR (${table.minimumValue} BETWEEN 0 AND 1000000000 AND ${table.minimumValue} = CAST(${table.minimumValue} AS INTEGER))) AND (${table.maximumValue} IS NULL OR (${table.maximumValue} BETWEEN 0 AND 1000000000 AND ${table.maximumValue} = CAST(${table.maximumValue} AS INTEGER)))) OR (${table.valueType} = 'decimal' AND (${table.minimumValue} IS NULL OR ${table.minimumValue} BETWEEN -1000000000000 AND 1000000000000) AND (${table.maximumValue} IS NULL OR ${table.maximumValue} BETWEEN -1000000000000 AND 1000000000000)) OR (${table.valueType} = 'duration' AND ${table.unit} = 'minutes' AND ${table.minimumValue} = 0 AND ${table.maximumValue} = 1440 AND ${table.decimalPlaces} = 0) OR (${table.valueType} = 'scale' AND ${table.unit} IS NULL AND ${table.minimumValue} BETWEEN 1 AND 10 AND ${table.maximumValue} BETWEEN 1 AND 10 AND ${table.minimumValue} = CAST(${table.minimumValue} AS INTEGER) AND ${table.maximumValue} = CAST(${table.maximumValue} AS INTEGER) AND ${table.decimalPlaces} = 0)`,
    ),
  ],
);

export type MetricDefinition = InferSelectModel<typeof metricDefinitionsTable>;
export type NewMetricDefinition = InferInsertModel<
  typeof metricDefinitionsTable
>;
