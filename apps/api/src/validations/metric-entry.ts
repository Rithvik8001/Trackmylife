import { z } from "zod";
import { MAX_ACTIVE_METRICS } from "../domain/metric-templates";
import {
  calendarDateRangeSchema,
  entryDateSchema,
} from "./calendar-date";

export const metricIdParamsSchema = z
  .object({
    metricId: z.uuid(),
  })
  .strict();

export const metricEntryDateParamsSchema = z
  .object({
    metricId: z.uuid(),
    entryDate: entryDateSchema,
  })
  .strict();

export const metricEntryDateOnlyParamsSchema = z
  .object({
    entryDate: entryDateSchema,
  })
  .strict();

export const saveMetricEntrySchema = z
  .object({
    value: z.number().finite(),
  })
  .strict();

export const metricEntryRangeQuerySchema = calendarDateRangeSchema;

const batchMetricEntrySchema = z
  .object({
    metricId: z.uuid(),
    value: z.number().finite(),
  })
  .strict();

export const batchSaveMetricEntriesSchema = z
  .object({
    entries: z
      .array(batchMetricEntrySchema)
      .min(1, "At least one entry is required")
      .max(
        MAX_ACTIVE_METRICS,
        `Cannot save more than ${MAX_ACTIVE_METRICS} entries at once`,
      ),
  })
  .strict()
  .superRefine(({ entries }, context) => {
    const seen = new Set<string>();

    for (const [index, entry] of entries.entries()) {
      if (seen.has(entry.metricId)) {
        context.addIssue({
          code: "custom",
          path: ["entries", index, "metricId"],
          message: "Duplicate metricId",
        });
        continue;
      }

      seen.add(entry.metricId);
    }
  });

export type MetricIdParams = z.infer<typeof metricIdParamsSchema>;
export type MetricEntryDateParams = z.infer<typeof metricEntryDateParamsSchema>;
export type MetricEntryDateOnlyParams = z.infer<
  typeof metricEntryDateOnlyParamsSchema
>;
export type SaveMetricEntryInput = z.infer<typeof saveMetricEntrySchema>;
export type MetricEntryRangeQuery = z.infer<typeof metricEntryRangeQuerySchema>;
export type BatchSaveMetricEntriesInput = z.infer<
  typeof batchSaveMetricEntriesSchema
>;
