import type { Context } from "hono";
import * as metricEntryService from "../services/metric-entry-service";
import type { AppEnv } from "../types/app-env";
import ApiResponse from "../utils/api-response";
import type {
  MetricEntriesByDateQuery,
  MetricEntryDateParams,
  MetricEntryRange,
  MetricIdParams,
  SaveMetricEntryInput,
} from "../validations/metric-entry";

type SaveMetricEntryContext = Context<
  AppEnv,
  string,
  {
    out: {
      param: MetricEntryDateParams;
      json: SaveMetricEntryInput;
    };
  }
>;

type GetMetricEntriesContext = Context<
  AppEnv,
  string,
  {
    out: {
      param: MetricIdParams;
      query: MetricEntryRange;
    };
  }
>;

type GetMetricEntriesByDateContext = Context<
  AppEnv,
  string,
  { out: { query: MetricEntriesByDateQuery } }
>;

export async function saveMetricEntry(c: SaveMetricEntryContext) {
  const { metricId, entryDate } = c.req.valid("param");
  const entry = await metricEntryService.saveMetricEntry(
    c.get("auth").userId,
    metricId,
    entryDate,
    c.req.valid("json"),
  );

  c.header("Cache-Control", "private, no-store");
  c.header("Location", `/api/v1/metrics/${metricId}/entries/${entryDate}`);

  return c.json(
    new ApiResponse(200, true, "Metric entry saved", { entry }),
    200,
  );
}

export async function getMetricEntries(c: GetMetricEntriesContext) {
  const { metricId } = c.req.valid("param");
  const range = c.req.valid("query");
  const { metric, entries } = await metricEntryService.getMetricEntriesForRange(
    c.get("auth").userId,
    metricId,
    range,
  );

  c.header("Cache-Control", "private, no-store");

  return c.json(
    new ApiResponse(200, true, "Metric entries retrieved", {
      metric,
      entries,
      range: {
        from: range.from,
        to: range.to,
        count: entries.length,
      },
    }),
    200,
  );
}

export async function getMetricEntriesByDate(c: GetMetricEntriesByDateContext) {
  const { date } = c.req.valid("query");
  const entries = await metricEntryService.getMetricEntriesForDate(
    c.get("auth").userId,
    date,
  );

  c.header("Cache-Control", "private, no-store");

  return c.json(
    new ApiResponse(200, true, "Metric entries retrieved", {
      date,
      entries,
      count: entries.length,
    }),
    200,
  );
}
