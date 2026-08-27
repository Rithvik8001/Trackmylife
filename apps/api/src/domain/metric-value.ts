import type { MetricValueType } from "./metric-templates";
import ApiError from "../utils/api-error";

export const COUNT_LIMIT = 1_000_000_000;
export const DECIMAL_LIMIT = 1_000_000_000_000;
export const DURATION_MINIMUM = 0;
export const DURATION_MAXIMUM = 1440;

export type MetricValueDefinition = {
  valueType: MetricValueType;
  minimumValue: number | null;
  maximumValue: number | null;
  decimalPlaces: number;
};

function valueError(path: string, message: string): never {
  throw new ApiError(400, "Validation failed", [{ path, message }]);
}

function roundToPlaces(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function assertInteger(value: number, path: string, label: string): void {
  if (!Number.isInteger(value)) {
    valueError(path, `${label} must be an integer`);
  }
}

function assertInRange(
  value: number,
  minimum: number,
  maximum: number,
  path: string,
  label: string,
): void {
  if (value < minimum || value > maximum) {
    valueError(path, `${label} must be between ${minimum} and ${maximum}`);
  }
}

export function parseMetricValue(
  definition: MetricValueDefinition,
  value: number,
  path = "value",
): number {
  if (!Number.isFinite(value)) {
    valueError(path, "Value must be a finite number");
  }

  switch (definition.valueType) {
    case "count": {
      assertInteger(value, path, "Count");
      const minimum = definition.minimumValue ?? 0;
      const maximum = definition.maximumValue ?? COUNT_LIMIT;
      assertInRange(value, minimum, maximum, path, "Count");
      return value;
    }
    case "decimal": {
      if (Math.abs(value) > DECIMAL_LIMIT) {
        valueError(
          path,
          `Decimal values must be between -${DECIMAL_LIMIT} and ${DECIMAL_LIMIT}`,
        );
      }
      const rounded = roundToPlaces(value, definition.decimalPlaces);
      if (
        definition.minimumValue != null &&
        rounded < definition.minimumValue
      ) {
        valueError(
          path,
          `Decimal values must be at least ${definition.minimumValue}`,
        );
      }
      if (
        definition.maximumValue != null &&
        rounded > definition.maximumValue
      ) {
        valueError(
          path,
          `Decimal values must be at most ${definition.maximumValue}`,
        );
      }
      return rounded;
    }
    case "duration": {
      assertInteger(value, path, "Duration");
      assertInRange(
        value,
        DURATION_MINIMUM,
        DURATION_MAXIMUM,
        path,
        "Duration",
      );
      return value;
    }
    case "scale": {
      assertInteger(value, path, "Scale");
      if (
        definition.minimumValue == null ||
        definition.maximumValue == null
      ) {
        throw new ApiError(500, "Internal server error");
      }
      assertInRange(
        value,
        definition.minimumValue,
        definition.maximumValue,
        path,
        "Scale",
      );
      return value;
    }
  }
}
