import { and, asc, count, eq, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "../database/config/connection";
import {
  metricDefinitionsTable,
  type MetricDefinition,
  type NewMetricDefinition,
} from "../database/models/metric-definitions";
import {
  getMetricTemplate,
  MAX_ACTIVE_METRICS,
  METRIC_TEMPLATES,
  METRIC_TEMPLATE_VERSION,
  normalizeMetricName,
} from "../domain/metric-templates";
import ApiError from "../utils/api-error";
import {
  databaseErrorIncludes,
  uniqueViolationTarget,
} from "../utils/database-error";
import type { CreateMetricInput } from "../validations/metric";

const metricPublicColumns = {
  metricId: metricDefinitionsTable.metricId,
  templateKey: metricDefinitionsTable.templateKey,
  name: metricDefinitionsTable.name,
  category: metricDefinitionsTable.category,
  valueType: metricDefinitionsTable.valueType,
  unit: metricDefinitionsTable.unit,
  minimumValue: metricDefinitionsTable.minimumValue,
  maximumValue: metricDefinitionsTable.maximumValue,
  decimalPlaces: metricDefinitionsTable.decimalPlaces,
  archivedAt: metricDefinitionsTable.archivedAt,
  createdAt: metricDefinitionsTable.createdAt,
  updatedAt: metricDefinitionsTable.updatedAt,
};

type PublicMetricRow = Pick<MetricDefinition, keyof typeof metricPublicColumns>;

export function toPublicMetric(metric: PublicMetricRow) {
  return {
    ...metric,
    kind:
      metric.templateKey === null
        ? ("custom" as const)
        : ("predefined" as const),
    status:
      metric.archivedAt === null
        ? ("active" as const)
        : ("archived" as const),
  };
}

export type PublicMetric = ReturnType<typeof toPublicMetric>;

export async function getOwnedMetric(userId: string, metricId: string) {
  const [metric] = await db
    .select(metricPublicColumns)
    .from(metricDefinitionsTable)
    .where(
      and(
        eq(metricDefinitionsTable.metricId, metricId),
        eq(metricDefinitionsTable.userId, userId),
      ),
    )
    .limit(1);

  if (!metric) {
    throw new ApiError(404, "Metric not found");
  }

  return metric;
}

function duplicateMetricError(path: "name" | "templateKey", message: string) {
  return new ApiError(409, "Metric creation failed", [{ path, message }]);
}

function quotaError() {
  return new ApiError(409, "Metric creation failed", [
    {
      path: "metrics",
      message: `A user can have at most ${MAX_ACTIVE_METRICS} active metrics`,
    },
  ]);
}

function buildMetricDefinition(
  userId: string,
  input: CreateMetricInput,
): NewMetricDefinition {
  if (input.kind === "predefined") {
    const template = getMetricTemplate(input.templateKey);
    if (!template) {
      throw new ApiError(400, "Validation failed", [
        { path: "templateKey", message: "Unknown predefined metric" },
      ]);
    }

    const { name, normalizedName } = normalizeMetricName(template.name);
    return {
      userId,
      templateKey: template.templateKey,
      templateVersion: METRIC_TEMPLATE_VERSION,
      name,
      normalizedName,
      category: template.category,
      valueType: template.valueType,
      unit: template.unit,
      minimumValue: template.minimumValue,
      maximumValue: template.maximumValue,
      decimalPlaces: template.decimalPlaces,
    };
  }

  const { name, normalizedName } = normalizeMetricName(input.name);
  const common = {
    userId,
    templateKey: null,
    templateVersion: null,
    name,
    normalizedName,
    category: "custom" as const,
    valueType: input.valueType,
  };

  switch (input.valueType) {
    case "count":
      return {
        ...common,
        unit: input.unit ?? null,
        minimumValue: input.minimumValue ?? null,
        maximumValue: input.maximumValue ?? null,
        decimalPlaces: 0,
      };
    case "decimal":
      return {
        ...common,
        unit: input.unit ?? null,
        minimumValue: input.minimumValue ?? null,
        maximumValue: input.maximumValue ?? null,
        decimalPlaces: input.decimalPlaces ?? 2,
      };
    case "duration":
      return {
        ...common,
        unit: "minutes",
        minimumValue: 0,
        maximumValue: 1440,
        decimalPlaces: 0,
      };
    case "scale":
      return {
        ...common,
        unit: null,
        minimumValue: input.minimumValue,
        maximumValue: input.maximumValue,
        decimalPlaces: 0,
      };
  }
}

export async function createMetric(userId: string, input: CreateMetricInput) {
  const values = buildMetricDefinition(userId, input);

  try {
    const metric = await db.transaction(async (tx) => {
      const identityCondition = values.templateKey
        ? or(
            eq(metricDefinitionsTable.templateKey, values.templateKey),
            eq(metricDefinitionsTable.normalizedName, values.normalizedName),
          )
        : eq(metricDefinitionsTable.normalizedName, values.normalizedName);

      const [duplicate] = await tx
        .select({
          templateKey: metricDefinitionsTable.templateKey,
          normalizedName: metricDefinitionsTable.normalizedName,
        })
        .from(metricDefinitionsTable)
        .where(and(eq(metricDefinitionsTable.userId, userId), identityCondition))
        .limit(1);

      if (duplicate) {
        if (
          values.templateKey !== null &&
          duplicate.templateKey === values.templateKey
        ) {
          throw duplicateMetricError(
            "templateKey",
            "This predefined metric has already been added",
          );
        }

        throw duplicateMetricError(
          input.kind === "custom" ? "name" : "templateKey",
          `A metric named "${values.name}" already exists`,
        );
      }

      const [activeMetricCount] = await tx
        .select({ value: count() })
        .from(metricDefinitionsTable)
        .where(
          and(
            eq(metricDefinitionsTable.userId, userId),
            isNull(metricDefinitionsTable.archivedAt),
          ),
        );

      if ((activeMetricCount?.value ?? 0) >= MAX_ACTIVE_METRICS) {
        throw quotaError();
      }

      const [createdMetric] = await tx
        .insert(metricDefinitionsTable)
        .values(values)
        .returning(metricPublicColumns);

      if (!createdMetric) {
        throw new Error("Database did not return the created metric");
      }

      return createdMetric;
    });

    return toPublicMetric(metric);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (databaseErrorIncludes(error, "metric_definitions_active_limit")) {
      throw quotaError();
    }

    const target = uniqueViolationTarget(error);
    if (target?.includes("template_key")) {
      throw duplicateMetricError(
        "templateKey",
        "This predefined metric has already been added",
      );
    }
    if (target?.includes("normalized_name")) {
      throw duplicateMetricError(
        "name",
        "A metric with this name already exists",
      );
    }

    throw error;
  }
}

export async function getMetrics(userId: string) {
  const [activeMetrics, claimedTemplates] = await Promise.all([
    db
      .select(metricPublicColumns)
      .from(metricDefinitionsTable)
      .where(
        and(
          eq(metricDefinitionsTable.userId, userId),
          isNull(metricDefinitionsTable.archivedAt),
        ),
      )
      .orderBy(
        asc(metricDefinitionsTable.createdAt),
        asc(metricDefinitionsTable.metricId),
      ),
    db
      .select({ templateKey: metricDefinitionsTable.templateKey })
      .from(metricDefinitionsTable)
      .where(
        and(
          eq(metricDefinitionsTable.userId, userId),
          isNotNull(metricDefinitionsTable.templateKey),
        ),
      ),
  ]);

  const claimedTemplateKeys = new Set(
    claimedTemplates.map(({ templateKey }) => templateKey),
  );
  const availableTemplates = METRIC_TEMPLATES.filter(
    ({ templateKey }) => !claimedTemplateKeys.has(templateKey),
  );
  const activeMetricCount = activeMetrics.length;

  return {
    metrics: activeMetrics.map(toPublicMetric),
    availableTemplates,
    limits: {
      activeMetricLimit: MAX_ACTIVE_METRICS,
      activeMetricCount,
      remainingSlots: Math.max(MAX_ACTIVE_METRICS - activeMetricCount, 0),
    },
  };
}
