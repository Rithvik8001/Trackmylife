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
  dailyCheckinRangeSchema,
  upsertDailyCheckinSchema,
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

dailyCheckinsRouter.put(
  "/:entryDate",
  bodyLimit({ maxSize: 4 * 1024 }),
  zValidator("param", dailyCheckinDateParamsSchema, validationHook),
  zValidator("json", upsertDailyCheckinSchema, validationHook),
  dailyCheckinController.upsert,
);

dailyCheckinsRouter.get(
  "/",
  zValidator("query", dailyCheckinRangeSchema, validationHook),
  dailyCheckinController.list,
);

export default dailyCheckinsRouter;
