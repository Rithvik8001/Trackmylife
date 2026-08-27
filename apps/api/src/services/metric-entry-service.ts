import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "../database/config/connection";
import { metricDefinitionsTable } from "../database/models/metric-definitions";
import { metricEntriesTable } from "../database/models/metric-entries";
import { assertMetricValue } from "../domain/metric-value";
import ApiError from "../utils/api-error";
import { databaseErrorIncludes } from "../utils/database-error";
import { getOwnedMetric, toPublicMetric } from "./metric-service";
import type {
  MetricEntryRange,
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

function archivedMetricError() {
  return new ApiError(409, "Metric entry failed", [
    {
      path: "metricId",
      message: "Cannot log values for an archived metric",
    },
  ]);
}

export async function saveMetricEntry(
  userId: string,
  metricId: string,
  entryDate: string,
  input: SaveMetricEntryInput,
) {
  const metric = await getOwnedMetric(userId, metricId);

  if (metric.archivedAt !== null) {
    throw archivedMetricError();
  }

  const valueIssue = assertMetricValue(metric, input.value);
  if (valueIssue) {
    throw new ApiError(400, "Validation failed", [valueIssue]);
  }

  const now = new Date();

  try {
    const [entry] = await db
      .insert(metricEntriesTable)
      .values({
        userId,
        metricId,
        entryDate,
        value: input.value,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [metricEntriesTable.metricId, metricEntriesTable.entryDate],
        set: {
          value: input.value,
          updatedAt: now,
        },
      })
      .returning(publicEntryColumns);

    if (!entry) {
      throw new Error("Database did not return the saved metric entry");
    }

    return entry;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (databaseErrorIncludes(error, "metric_entries_archived")) {
      throw archivedMetricError();
    }

    throw error;
  }
}

export async function getMetricEntriesForRange(
  userId: string,
  metricId: string,
  range: MetricEntryRange,
) {
  const metric = await getOwnedMetric(userId, metricId);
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
    metric: toPublicMetric(metric),
    entries,
  };
}

export async function getMetricEntriesForDate(userId: string, date: string) {
  return db
    .select(publicEntryColumns)
    .from(metricEntriesTable)
    .innerJoin(
      metricDefinitionsTable,
      eq(metricEntriesTable.metricId, metricDefinitionsTable.metricId),
    )
    .where(
      and(
        eq(metricEntriesTable.userId, userId),
        eq(metricEntriesTable.entryDate, date),
      ),
    )
    .orderBy(
      asc(metricDefinitionsTable.createdAt),
      asc(metricDefinitionsTable.metricId),
    );
}
