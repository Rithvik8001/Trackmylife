import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import * as metricController from "../../controllers/metric-controller";
import { csrfGuard } from "../../middlewares/csrf-guard";
import { rateLimitByUser } from "../../middlewares/rate-limit";
import { requireAuth } from "../../middlewares/require-auth";
import type { AppEnv } from "../../types/app-env";
import { CLIENT_URL } from "../../utils/env";
import {
  createMetricSchema,
  getMetricsQuerySchema,
} from "../../validations/metric";
import { validationHook } from "../../validations/validate";

const metricsRouter = new Hono<AppEnv>();
const MINUTE = 60 * 1000;

metricsRouter.use("*", csrfGuard([CLIENT_URL]));
metricsRouter.use("*", requireAuth);

metricsRouter.post(
  "/",
  rateLimitByUser({ name: "metric-create", limit: 20, windowMs: MINUTE }),
  bodyLimit({ maxSize: 4 * 1024 }),
  zValidator("json", createMetricSchema, validationHook),
  metricController.createMetric,
);

metricsRouter.get(
  "/",
  rateLimitByUser({ name: "metric-list", limit: 120, windowMs: MINUTE }),
  zValidator("query", getMetricsQuerySchema, validationHook),
  metricController.getMetrics,
);

export default metricsRouter;
