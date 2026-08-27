import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "../database/config/connection";
import { dailyCheckinsTable } from "../database/models/daily-checkins";
import type {
  DailyCheckinRange,
  UpsertDailyCheckin,
} from "../validations/daily-checkin";

const publicCheckinColumns = {
  checkinId: dailyCheckinsTable.checkinId,
  entryDate: dailyCheckinsTable.entryDate,
  rating: dailyCheckinsTable.rating,
  note: dailyCheckinsTable.note,
  createdAt: dailyCheckinsTable.createdAt,
  updatedAt: dailyCheckinsTable.updatedAt,
};

/**
 * The unique user/date index makes this one atomic operation. Concurrent PUTs
 * cannot create duplicate check-ins, and the last completed write wins.
 */
export async function upsertDailyCheckin(
  userId: string,
  entryDate: string,
  input: UpsertDailyCheckin,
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

export async function listDailyCheckins(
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
