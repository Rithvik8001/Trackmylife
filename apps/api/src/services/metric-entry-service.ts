import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "../database/config/connection";
import { metricDefinitionsTable } from "../database/models/metric-definitions";
import { metricEntriesTable } from "../database/models/metric-entries";
import type { MetricValueType } from "../domain/metric-templates";
import { parseMetricValue } from "../domain/metric-value";
import ApiError from "../utils/api-error";
import { databaseErrorIncludes } from "../utils/database-error";
import type {
  BatchSaveMetricEntriesInput,
  MetricEntryRangeQuery,
  SaveMetricEntryInput,
} from "../validations/metric-entry";

const publicEntryColumns = {
  entryId: metricEntriesTable.entryId,
  metricId: metricEntriesTable.metricId,
  entryDate: metricEntriesTable.entryDate,
  value: metricEntriesTable.value,
  createdAt: metricEntriesTable.createdAt,
  updatedAt: metricEntriesTable.updatedAt,
};

const definitionColumns = {
  metricId: metricDefinitionsTable.metricId,
  valueType: metricDefinitionsTable.valueType,
  minimumValue: metricDefinitionsTable.minimumValue,
  maximumValue: metricDefinitionsTable.maximumValue,
  decimalPlaces: metricDefinitionsTable.decimalPlaces,
  archivedAt: metricDefinitionsTable.archivedAt,
};

type OwnedMetric = {
  metricId: string;
  valueType: MetricValueType;
  minimumValue: number | null;
  maximumValue: number | null;
  decimalPlaces: number;
  archivedAt: Date | null;
};

function metricNotFound(path = "metricId"): ApiError {
  return new ApiError(404, "Metric not found", [
    { path, message: "Metric not found" },
  ]);
}

function archivedMetricError(path = "metricId"): ApiError {
  return new ApiError(409, "Metric is archived", [
    { path, message: "Cannot write to an archived metric" },
  ]);
}

function mapEntryWriteError(error: unknown, path = "metricId"): never {
  if (error instanceof ApiError) {
    throw error;
  }

  if (databaseErrorIncludes(error, "metric_entries_archived")) {
    throw archivedMetricError(path);
  }

  if (databaseErrorIncludes(error, "metric_entries_user_mismatch")) {
    throw metricNotFound(path);
  }

  throw error;
}

async function getOwnedMetric(
  userId: string,
  metricId: string,
): Promise<OwnedMetric> {
  const [metric] = await db
    .select(definitionColumns)
    .from(metricDefinitionsTable)
    .where(
      and(
        eq(metricDefinitionsTable.metricId, metricId),
        eq(metricDefinitionsTable.userId, userId),
      ),
    )
    .limit(1);

  if (!metric) {
    throw metricNotFound();
  }

  return metric;
}

function requireActiveMetric(metric: OwnedMetric, path = "metricId"): void {
  if (metric.archivedAt !== null) {
    throw archivedMetricError(path);
  }
}

export async function saveMetricEntry(
  userId: string,
  metricId: string,
  entryDate: string,
  input: SaveMetricEntryInput,
) {
  const metric = await getOwnedMetric(userId, metricId);
  requireActiveMetric(metric);

  const value = parseMetricValue(metric, input.value);
  const now = new Date();

  try {
    const [entry] = await db
      .insert(metricEntriesTable)
      .values({
        userId,
        metricId,
        entryDate,
        value,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [metricEntriesTable.metricId, metricEntriesTable.entryDate],
        set: {
          value,
          updatedAt: now,
        },
      })
      .returning(publicEntryColumns);

    if (!entry) {
      throw new ApiError(500, "Internal server error");
    }

    return entry;
  } catch (error) {
    mapEntryWriteError(error);
  }
}

export async function saveMetricEntriesBatch(
  userId: string,
  entryDate: string,
  input: BatchSaveMetricEntriesInput,
) {
  try {
    return await db.transaction(async (tx) => {
      const metricIds = input.entries.map((entry) => entry.metricId);
      const metrics = await tx
        .select(definitionColumns)
        .from(metricDefinitionsTable)
        .where(
          and(
            eq(metricDefinitionsTable.userId, userId),
            inArray(metricDefinitionsTable.metricId, metricIds),
          ),
        );

      const metricsById = new Map(
        metrics.map((metric) => [metric.metricId, metric]),
      );
      const now = new Date();
      const rows = input.entries.map((entry, index) => {
        const metric = metricsById.get(entry.metricId);
        const path = `entries.${index}.metricId`;

        if (!metric) {
          throw metricNotFound(path);
        }

        requireActiveMetric(metric, path);

        return {
          userId,
          metricId: entry.metricId,
          entryDate,
          value: parseMetricValue(metric, entry.value, `entries.${index}.value`),
          updatedAt: now,
        };
      });

      const saved = await tx
        .insert(metricEntriesTable)
        .values(rows)
        .onConflictDoUpdate({
          target: [metricEntriesTable.metricId, metricEntriesTable.entryDate],
          set: {
            value: sql`excluded.value`,
            updatedAt: now,
          },
        })
        .returning(publicEntryColumns);

      if (saved.length !== rows.length) {
        throw new ApiError(500, "Internal server error");
      }

      return [...saved].sort((left, right) =>
        left.metricId.localeCompare(right.metricId),
      );
    });
  } catch (error) {
    mapEntryWriteError(error);
  }
}

export async function getMetricEntriesForRange(
  userId: string,
  metricId: string,
  range: MetricEntryRangeQuery,
) {
  await getOwnedMetric(userId, metricId);

  const entries = await db
    .select(publicEntryColumns)
    .from(metricEntriesTable)
    .where(
      and(
        eq(metricEntriesTable.userId, userId),
        eq(metricEntriesTable.metricId, metricId),
        gte(metricEntriesTable.entryDate, range.from),
        lte(metricEntriesTable.entryDate, range.to),
      ),
    )
    .orderBy(asc(metricEntriesTable.entryDate));

  return {
    entries,
    range: {
      from: range.from,
      to: range.to,
      count: entries.length,
    },
  };
}

export async function deleteMetricEntry(
  userId: string,
  metricId: string,
  entryDate: string,
) {
  const metric = await getOwnedMetric(userId, metricId);
  requireActiveMetric(metric);

  const deleted = await db
    .delete(metricEntriesTable)
    .where(
      and(
        eq(metricEntriesTable.userId, userId),
        eq(metricEntriesTable.metricId, metricId),
        eq(metricEntriesTable.entryDate, entryDate),
      ),
    )
    .returning({ entryId: metricEntriesTable.entryId });

  return {
    metricId,
    entryDate,
    deleted: deleted.length > 0,
  };
}
