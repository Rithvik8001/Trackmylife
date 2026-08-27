import { z } from "zod";
import {
  differenceInCalendarDays,
  isCalendarDate,
} from "../utils/calendar-date";

const MAX_RANGE_ENTRIES = 366;

export const entryDateSchema = z
  .string()
  .refine(isCalendarDate, "Must be a real calendar date in YYYY-MM-DD format");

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

export const dailyCheckinRangeSchema = z
  .object({
    from: entryDateSchema,
    to: entryDateSchema,
  })
  .strict()
  .superRefine(({ from, to }, context) => {
    const rangeLength = differenceInCalendarDays(from, to);

    if (rangeLength < 0) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "Must be on or after from",
      });
      return;
    }

    if (rangeLength >= MAX_RANGE_ENTRIES) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: `Date range cannot exceed ${MAX_RANGE_ENTRIES} days`,
      });
    }
  });

export const dailyCheckinInsightsQuerySchema = dailyCheckinRangeSchema;

export type DailyCheckinDateParams = z.infer<
  typeof dailyCheckinDateParamsSchema
>;
export type SaveDailyCheckinInput = z.infer<typeof saveDailyCheckinSchema>;
export type DailyCheckinRange = z.infer<typeof dailyCheckinRangeSchema>;
export type DailyCheckinInsightsQuery = z.infer<
  typeof dailyCheckinInsightsQuerySchema
>;
