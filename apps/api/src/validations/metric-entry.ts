import { z } from "zod";
import { dateRangeSchema, entryDateSchema } from "./calendar";

export const metricIdParamSchema = z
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

export const saveMetricEntrySchema = z
  .object({
    value: z.number().finite(),
  })
  .strict();

export const metricEntryRangeQuerySchema = dateRangeSchema;

export const metricEntriesByDateQuerySchema = z
  .object({
    date: entryDateSchema,
  })
  .strict();

export type MetricIdParams = z.infer<typeof metricIdParamSchema>;
export type MetricEntryDateParams = z.infer<typeof metricEntryDateParamsSchema>;
export type SaveMetricEntryInput = z.infer<typeof saveMetricEntrySchema>;
export type MetricEntryRange = z.infer<typeof metricEntryRangeQuerySchema>;
export type MetricEntriesByDateQuery = z.infer<
  typeof metricEntriesByDateQuerySchema
>;
