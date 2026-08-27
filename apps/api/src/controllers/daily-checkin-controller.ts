import type { Context } from "hono";
import * as dailyCheckinService from "../services/daily-checkin-service";
import type { AppEnv } from "../types/app-env";
import ApiResponse from "../utils/api-response";
import type {
  DailyCheckinDateParams,
  DailyCheckinInsightsQuery,
  DailyCheckinRange,
  SaveDailyCheckinInput,
} from "../validations/daily-checkin";

type SaveDailyCheckinContext = Context<
  AppEnv,
  string,
  {
    out: {
      param: DailyCheckinDateParams;
      json: SaveDailyCheckinInput;
    };
  }
>;

type GetDailyCheckinsContext = Context<
  AppEnv,
  string,
  { out: { query: DailyCheckinRange } }
>;

type GetDailyCheckinInsightsContext = Context<
  AppEnv,
  string,
  { out: { query: DailyCheckinInsightsQuery } }
>;

export async function saveDailyCheckin(c: SaveDailyCheckinContext) {
  const { entryDate } = c.req.valid("param");
  const checkin = await dailyCheckinService.saveDailyCheckin(
    c.get("auth").userId,
    entryDate,
    c.req.valid("json"),
  );

  c.header("Cache-Control", "private, no-store");
  c.header("Location", `/api/v1/daily-checkins/${entryDate}`);

  return c.json(
    new ApiResponse(200, true, "Daily check-in saved", { checkin }),
    200,
  );
}

export async function getDailyCheckins(c: GetDailyCheckinsContext) {
  const range = c.req.valid("query");
  const checkins = await dailyCheckinService.getDailyCheckinsForRange(
    c.get("auth").userId,
    range,
  );

  c.header("Cache-Control", "private, no-store");

  return c.json(
    new ApiResponse(200, true, "Daily check-ins retrieved", {
      checkins,
      range: {
        from: range.from,
        to: range.to,
        count: checkins.length,
      },
    }),
    200,
  );
}

export async function getDailyCheckinInsights(
  c: GetDailyCheckinInsightsContext,
) {
  const insights = await dailyCheckinService.getDailyCheckinInsights(
    c.get("auth").userId,
    c.req.valid("query"),
  );

  c.header("Cache-Control", "private, no-store");

  return c.json(
    new ApiResponse(
      200,
      true,
      "Daily check-in insights retrieved",
      insights,
    ),
    200,
  );
}
