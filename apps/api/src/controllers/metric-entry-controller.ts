import type { Context } from "hono";
import * as metricEntryService from "../services/metric-entry-service";
import type { AppEnv } from "../types/app-env";
import ApiResponse from "../utils/api-response";
import type {
  BatchSaveMetricEntriesInput,
  MetricEntryDateOnlyParams,
  MetricEntryDateParams,
  MetricEntryRangeQuery,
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

type BatchSaveMetricEntriesContext = Context<
  AppEnv,
  string,
  {
    out: {
      param: MetricEntryDateOnlyParams;
      json: BatchSaveMetricEntriesInput;
    };
  }
>;

type GetMetricEntriesContext = Context<
  AppEnv,
  string,
  {
    out: {
      param: MetricIdParams;
      query: MetricEntryRangeQuery;
    };
  }
>;

type DeleteMetricEntryContext = Context<
  AppEnv,
  string,
  {
    out: {
      param: MetricEntryDateParams;
    };
  }
>;

function privateNoStore(c: Context<AppEnv>) {
  c.header("Cache-Control", "private, no-store");
}

export async function saveMetricEntry(c: SaveMetricEntryContext) {
  const { metricId, entryDate } = c.req.valid("param");
  const entry = await metricEntryService.saveMetricEntry(
    c.get("auth").userId,
    metricId,
    entryDate,
    c.req.valid("json"),
  );

  privateNoStore(c);

  return c.json(
    new ApiResponse(200, true, "Metric entry saved", { entry }),
    200,
  );
}

export async function saveMetricEntriesBatch(
  c: BatchSaveMetricEntriesContext,
) {
  const { entryDate } = c.req.valid("param");
  const entries = await metricEntryService.saveMetricEntriesBatch(
    c.get("auth").userId,
    entryDate,
    c.req.valid("json"),
  );

  privateNoStore(c);

  return c.json(
    new ApiResponse(200, true, "Metric entries saved", { entries }),
    200,
  );
}

export async function getMetricEntries(c: GetMetricEntriesContext) {
  const { metricId } = c.req.valid("param");
  const data = await metricEntryService.getMetricEntriesForRange(
    c.get("auth").userId,
    metricId,
    c.req.valid("query"),
  );

  privateNoStore(c);

  return c.json(
    new ApiResponse(200, true, "Metric entries retrieved", data),
    200,
  );
}

export async function deleteMetricEntry(c: DeleteMetricEntryContext) {
  const { metricId, entryDate } = c.req.valid("param");
  const result = await metricEntryService.deleteMetricEntry(
    c.get("auth").userId,
    metricId,
    entryDate,
  );

  privateNoStore(c);

  return c.json(
    new ApiResponse(200, true, "Metric entry cleared", result),
    200,
  );
}
