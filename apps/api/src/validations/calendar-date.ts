import { z } from "zod";
import {
  differenceInCalendarDays,
  isCalendarDate,
} from "../utils/calendar-date";

export const MAX_RANGE_ENTRIES = 366;

export const entryDateSchema = z
  .string()
  .refine(isCalendarDate, "Must be a real calendar date in YYYY-MM-DD format");

export const calendarDateRangeSchema = z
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

export type CalendarDateRange = z.infer<typeof calendarDateRangeSchema>;
