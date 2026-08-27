const ENTRY_DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function parseCalendarDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(0);
  parsed.setUTCHours(0, 0, 0, 0);
  parsed.setUTCFullYear(year!, month! - 1, day);
  return parsed;
}

/** Validates both the YYYY-MM-DD shape and the Gregorian calendar date. */
export function isCalendarDate(value: string): boolean {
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

export function differenceInCalendarDays(from: string, to: string): number {
  return (
    (parseCalendarDate(to).getTime() - parseCalendarDate(from).getTime()) /
    MILLISECONDS_PER_DAY
  );
}
