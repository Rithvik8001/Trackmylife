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
  batchSaveMetricEntriesSchema,
  metricEntryDateOnlyParamsSchema,
  metricEntryDateParamsSchema,
  metricEntryRangeQuerySchema,
  metricIdParamsSchema,
  saveMetricEntrySchema,
} from "../../validations/metric-entry";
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

metricsRouter.put(
  "/entries/:entryDate",
  rateLimitByUser({ name: "metric-entry-batch", limit: 60, windowMs: MINUTE }),
  bodyLimit({ maxSize: 4 * 1024 }),
  zValidator("param", metricEntryDateOnlyParamsSchema, validationHook),
  zValidator("json", batchSaveMetricEntriesSchema, validationHook),
  metricEntryController.saveMetricEntriesBatch,
);

metricsRouter.put(
  "/:metricId/entries/:entryDate",
  rateLimitByUser({ name: "metric-entry-save", limit: 60, windowMs: MINUTE }),
  bodyLimit({ maxSize: 4 * 1024 }),
  zValidator("param", metricEntryDateParamsSchema, validationHook),
  zValidator("json", saveMetricEntrySchema, validationHook),
  metricEntryController.saveMetricEntry,
);

metricsRouter.delete(
  "/:metricId/entries/:entryDate",
  rateLimitByUser({ name: "metric-entry-delete", limit: 60, windowMs: MINUTE }),
  zValidator("param", metricEntryDateParamsSchema, validationHook),
  metricEntryController.deleteMetricEntry,
);

metricsRouter.get(
  "/:metricId/entries",
  rateLimitByUser({ name: "metric-entry-list", limit: 120, windowMs: MINUTE }),
  zValidator("param", metricIdParamsSchema, validationHook),
  zValidator("query", metricEntryRangeQuerySchema, validationHook),
  metricEntryController.getMetricEntries,
);

export default metricsRouter;
