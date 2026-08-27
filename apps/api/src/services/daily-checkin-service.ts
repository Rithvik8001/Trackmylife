import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "../database/config/connection";
import { dailyCheckinsTable } from "../database/models/daily-checkins";
import { differenceInCalendarDays } from "../utils/calendar-date";
import type {
  DailyCheckinInsightsQuery,
  DailyCheckinRange,
  SaveDailyCheckinInput,
} from "../validations/daily-checkin";

const publicCheckinColumns = {
  checkinId: dailyCheckinsTable.checkinId,
  entryDate: dailyCheckinsTable.entryDate,
  rating: dailyCheckinsTable.rating,
  note: dailyCheckinsTable.note,
  createdAt: dailyCheckinsTable.createdAt,
  updatedAt: dailyCheckinsTable.updatedAt,
};

const emptyRatingDistribution = () => ({
  1: 0,
  2: 0,
  3: 0,
  4: 0,
  5: 0,
  6: 0,
  7: 0,
  8: 0,
  9: 0,
  10: 0,
});

type RatingDistribution = ReturnType<typeof emptyRatingDistribution>;

export type DailyCheckinInsights = {
  range: DailyCheckinInsightsQuery;
  loggedDays: number;
  averageRating: number | null;
  highestRating: number | null;
  lowestRating: number | null;
  longestStreak: number;
  ratingDistribution: RatingDistribution;
};

export async function saveDailyCheckin(
  userId: string,
  entryDate: string,
  input: SaveDailyCheckinInput,
) {
  const now = new Date();
  const [checkin] = await db
    .insert(dailyCheckinsTable)
    .values({
      userId,
      entryDate,
      rating: input.rating,
      note: input.note ?? null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [dailyCheckinsTable.userId, dailyCheckinsTable.entryDate],
      set: {
        rating: input.rating,
        note: input.note ?? null,
        updatedAt: now,
      },
    })
    .returning(publicCheckinColumns);

  if (!checkin) {
    throw new Error("Database did not return the saved daily check-in");
  }

  return checkin;
}

export async function getDailyCheckinsForRange(
  userId: string,
  range: DailyCheckinRange,
) {
  return db
    .select(publicCheckinColumns)
    .from(dailyCheckinsTable)
    .where(
      and(
        eq(dailyCheckinsTable.userId, userId),
        gte(dailyCheckinsTable.entryDate, range.from),
        lte(dailyCheckinsTable.entryDate, range.to),
      ),
    )
    .orderBy(asc(dailyCheckinsTable.entryDate));
}

export async function getDailyCheckinInsights(
  userId: string,
  range: DailyCheckinInsightsQuery,
): Promise<DailyCheckinInsights> {
  const rows = await db
    .select({
      entryDate: dailyCheckinsTable.entryDate,
      rating: dailyCheckinsTable.rating,
    })
    .from(dailyCheckinsTable)
    .where(
      and(
        eq(dailyCheckinsTable.userId, userId),
        gte(dailyCheckinsTable.entryDate, range.from),
        lte(dailyCheckinsTable.entryDate, range.to),
      ),
    )
    .orderBy(asc(dailyCheckinsTable.entryDate));

  const ratingDistribution = emptyRatingDistribution();

  if (rows.length === 0) {
    return {
      range,
      loggedDays: 0,
      averageRating: null,
      highestRating: null,
      lowestRating: null,
      longestStreak: 0,
      ratingDistribution,
    };
  }

  let ratingSum = 0;
  let highestRating = rows[0]!.rating;
  let lowestRating = rows[0]!.rating;
  let currentStreak = 0;
  let longestStreak = 0;
  let previousEntryDate: string | null = null;

  for (const row of rows) {
    ratingSum += row.rating;
    highestRating = Math.max(highestRating, row.rating);
    lowestRating = Math.min(lowestRating, row.rating);

    const rating = row.rating as keyof RatingDistribution;
    ratingDistribution[rating] += 1;

    currentStreak =
      previousEntryDate !== null &&
      differenceInCalendarDays(previousEntryDate, row.entryDate) === 1
        ? currentStreak + 1
        : 1;
    longestStreak = Math.max(longestStreak, currentStreak);
    previousEntryDate = row.entryDate;
  }

  return {
    range,
    loggedDays: rows.length,
    averageRating: Math.round((ratingSum / rows.length) * 100) / 100,
    highestRating,
    lowestRating,
    longestStreak,
    ratingDistribution,
  };
}
