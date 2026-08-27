import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import * as metricController from "../../controllers/metric-controller";
import * as metricEntryController from "../../controllers/metric-entry-controller";
import { csrfGuard } from "../../middlewares/csrf-guard";
import { rateLimitByUser } from "../../middlewares/rate-limit";
import { requireAuth } from "../../middlewares/require-auth";
import type { AppEnv } from "../../types/app-env";
import { CLIENT_URL } from "../../utils/env";
import {
  createMetricSchema,
  getMetricsQuerySchema,
} from "../../validations/metric";
import {
  metricEntriesByDateQuerySchema,
  metricEntryDateParamsSchema,
  metricEntryRangeQuerySchema,
  metricIdParamSchema,
  saveMetricEntrySchema,
} from "../../validations/metric-entry";
import { validationHook } from "../../validations/validate";

const metricsRouter = new Hono<AppEnv>();
const MINUTE = 60 * 1000;

metricsRouter.use("*", csrfGuard([CLIENT_URL]));
metricsRouter.use("*", requireAuth);

metricsRouter.get(
  "/entries",
  rateLimitByUser({
    name: "metric-entries-by-date",
    limit: 120,
    windowMs: MINUTE,
  }),
  zValidator("query", metricEntriesByDateQuerySchema, validationHook),
  metricEntryController.getMetricEntriesByDate,
);

metricsRouter.put(
  "/:metricId/entries/:entryDate",
  rateLimitByUser({ name: "metric-entry-save", limit: 120, windowMs: MINUTE }),
  bodyLimit({ maxSize: 4 * 1024 }),
  zValidator("param", metricEntryDateParamsSchema, validationHook),
  zValidator("json", saveMetricEntrySchema, validationHook),
  metricEntryController.saveMetricEntry,
);

metricsRouter.get(
  "/:metricId/entries",
  rateLimitByUser({ name: "metric-entry-range", limit: 120, windowMs: MINUTE }),
  zValidator("param", metricIdParamSchema, validationHook),
  zValidator("query", metricEntryRangeQuerySchema, validationHook),
  metricEntryController.getMetricEntries,
);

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
