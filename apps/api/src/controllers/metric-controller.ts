import type { Context } from "hono";
import * as metricService from "../services/metric-service";
import type { AppEnv } from "../types/app-env";
import ApiResponse from "../utils/api-response";
import type {
  CreateMetricInput,
  GetMetricsQuery,
} from "../validations/metric";

type CreateMetricContext = Context<
  AppEnv,
  string,
  { out: { json: CreateMetricInput } }
>;

type GetMetricsContext = Context<
  AppEnv,
  string,
  { out: { query: GetMetricsQuery } }
>;

export async function createMetric(c: CreateMetricContext) {
  const metric = await metricService.createMetric(
    c.get("auth").userId,
    c.req.valid("json"),
  );

  c.header("Cache-Control", "private, no-store");

  return c.json(
    new ApiResponse(201, true, "Metric created", { metric }),
    201,
  );
}

export async function getMetrics(c: GetMetricsContext) {
  const data = await metricService.getMetrics(c.get("auth").userId);

  c.header("Cache-Control", "private, no-store");

  return c.json(new ApiResponse(200, true, "Metrics retrieved", data), 200);
}
