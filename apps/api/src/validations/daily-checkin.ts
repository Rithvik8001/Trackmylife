import { z } from "zod";
import {
  calendarDateRangeSchema,
  entryDateSchema,
} from "./calendar-date";

export { entryDateSchema };

export const dailyCheckinDateParamsSchema = z
  .object({ entryDate: entryDateSchema })
  .strict();

export const saveDailyCheckinSchema = z
  .object({
    rating: z.number().int().min(1).max(10),
    note: z
      .string()
      .trim()
      .max(1000)
      .transform((value) => value || null)
      .nullable()
      .optional(),
  })
  .strict();

export const dailyCheckinRangeSchema = calendarDateRangeSchema;

export const dailyCheckinInsightsQuerySchema = dailyCheckinRangeSchema;

export type DailyCheckinDateParams = z.infer<
  typeof dailyCheckinDateParamsSchema
>;
export type SaveDailyCheckinInput = z.infer<typeof saveDailyCheckinSchema>;
export type DailyCheckinRange = z.infer<typeof dailyCheckinRangeSchema>;
export type DailyCheckinInsightsQuery = z.infer<
  typeof dailyCheckinInsightsQuerySchema
>;
