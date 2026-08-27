import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import * as dailyCheckinController from "../../controllers/daily-checkin-controller";
import { csrfGuard } from "../../middlewares/csrf-guard";
import { rateLimitByUser } from "../../middlewares/rate-limit";
import { requireAuth } from "../../middlewares/require-auth";
import type { AppEnv } from "../../types/app-env";
import { CLIENT_URL } from "../../utils/env";
import {
  dailyCheckinDateParamsSchema,
  dailyCheckinInsightsQuerySchema,
  dailyCheckinRangeSchema,
  saveDailyCheckinSchema,
} from "../../validations/daily-checkin";
import { validationHook } from "../../validations/validate";

const dailyCheckinsRouter = new Hono<AppEnv>();
const MINUTE = 60 * 1000;

dailyCheckinsRouter.use("*", csrfGuard([CLIENT_URL]));
dailyCheckinsRouter.use("*", requireAuth);
dailyCheckinsRouter.use(
  "*",
  rateLimitByUser({ name: "daily-checkins", limit: 240, windowMs: MINUTE }),
);

dailyCheckinsRouter.get(
  "/insights",
  rateLimitByUser({
    name: "daily-checkin-insights",
    limit: 60,
    windowMs: MINUTE,
  }),
  zValidator("query", dailyCheckinInsightsQuerySchema, validationHook),
  dailyCheckinController.getDailyCheckinInsights,
);

dailyCheckinsRouter.put(
  "/:entryDate",
  bodyLimit({ maxSize: 4 * 1024 }),
  zValidator("param", dailyCheckinDateParamsSchema, validationHook),
  zValidator("json", saveDailyCheckinSchema, validationHook),
  dailyCheckinController.saveDailyCheckin,
);

dailyCheckinsRouter.get(
  "/",
  zValidator("query", dailyCheckinRangeSchema, validationHook),
  dailyCheckinController.getDailyCheckins,
);

export default dailyCheckinsRouter;
