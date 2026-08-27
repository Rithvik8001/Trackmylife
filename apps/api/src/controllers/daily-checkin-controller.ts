import type { Context } from "hono";
import {
  listDailyCheckins,
  upsertDailyCheckin,
} from "../services/daily-checkin-service";
import type { AppEnv } from "../types/app-env";
import ApiResponse from "../utils/api-response";
import type {
  DailyCheckinDateParams,
  DailyCheckinRange,
  UpsertDailyCheckin,
} from "../validations/daily-checkin";

type UpsertContext = Context<
  AppEnv,
  string,
  {
    out: {
      param: DailyCheckinDateParams;
      json: UpsertDailyCheckin;
    };
  }
>;

type ListContext = Context<
  AppEnv,
  string,
  { out: { query: DailyCheckinRange } }
>;

export async function upsert(c: UpsertContext) {
  const { entryDate } = c.req.valid("param");
  const checkin = await upsertDailyCheckin(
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

export async function list(c: ListContext) {
  const range = c.req.valid("query");
  const checkins = await listDailyCheckins(c.get("auth").userId, range);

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
