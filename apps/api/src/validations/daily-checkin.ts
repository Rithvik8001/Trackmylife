import { z } from "zod";

const ENTRY_DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_RANGE_ENTRIES = 366;

function parseCalendarDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year!, month! - 1, day);
  return parsed;
}

function isCalendarDate(value: string): boolean {
  if (!ENTRY_DATE_PATTERN.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const parsed = parseCalendarDate(value);

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month! - 1 &&
    parsed.getUTCDate() === day
  );
}

function toEpochDay(value: string): number {
  return parseCalendarDate(value).getTime() / MILLISECONDS_PER_DAY;
}

export const entryDateSchema = z
  .string()
  .refine(isCalendarDate, "Must be a real calendar date in YYYY-MM-DD format");

export const dailyCheckinDateParamsSchema = z
  .object({ entryDate: entryDateSchema })
  .strict();

export const upsertDailyCheckinSchema = z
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
    const firstDay = toEpochDay(from);
    const lastDay = toEpochDay(to);

    if (firstDay > lastDay) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: "Must be on or after from",
      });
      return;
    }

    if (lastDay - firstDay >= MAX_RANGE_ENTRIES) {
      context.addIssue({
        code: "custom",
        path: ["to"],
        message: `Date range cannot exceed ${MAX_RANGE_ENTRIES} days`,
      });
    }
  });

export type DailyCheckinDateParams = z.infer<
  typeof dailyCheckinDateParamsSchema
>;
export type UpsertDailyCheckin = z.infer<typeof upsertDailyCheckinSchema>;
export type DailyCheckinRange = z.infer<typeof dailyCheckinRangeSchema>;
