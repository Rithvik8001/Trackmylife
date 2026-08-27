import {
  COUNT_LIMIT,
  DECIMAL_LIMIT,
  type MetricValueType,
} from "./metric-templates";

export type MetricValueIssue = {
  path: "value";
  message: string;
};

export type MetricValueDefinition = {
  valueType: MetricValueType;
  minimumValue: number | null;
  maximumValue: number | null;
  decimalPlaces: number;
};

function issue(message: string): MetricValueIssue {
  return { path: "value", message };
}

function fractionalDigitCount(value: number): number {
  if (Number.isInteger(value)) {
    return 0;
  }

  const exponential = value.toExponential();
  const [mantissa, exponentRaw] = exponential.split("e") as [string, string];
  const exponent = Number(exponentRaw);
  const fractionLength = (mantissa.split(".")[1] ?? "").length;
  return Math.max(0, fractionLength - exponent);
}

function integerBoundsMessage(label: string, min: number, max: number, unit = "") {
  return `${label} must be between ${min} and ${max}${unit}`;
}

/**
 * Validates a logged value against a metric definition.
 * Returns a field issue, or null when the value is accepted.
 */
export function assertMetricValue(
  metric: MetricValueDefinition,
  value: number,
): MetricValueIssue | null {
  if (!Number.isFinite(value)) {
    return issue("Value must be a finite number");
  }

  switch (metric.valueType) {
    case "count": {
      const min = metric.minimumValue ?? 0;
      const max = metric.maximumValue ?? COUNT_LIMIT;
      if (!Number.isInteger(value)) {
        return issue("Count values must be integers");
      }
      if (value < min || value > max) {
        return issue(integerBoundsMessage("Count values", min, max));
      }
      return null;
    }
    case "decimal": {
      const min = metric.minimumValue ?? -DECIMAL_LIMIT;
      const max = metric.maximumValue ?? DECIMAL_LIMIT;
      if (value < min || value > max) {
        return issue(integerBoundsMessage("Decimal values", min, max));
      }
      if (fractionalDigitCount(value) > metric.decimalPlaces) {
        return issue(
          `Decimal values cannot have more than ${metric.decimalPlaces} decimal places`,
        );
      }
      return null;
    }
    case "duration": {
      const min = metric.minimumValue ?? 0;
      const max = metric.maximumValue ?? 1440;
      if (!Number.isInteger(value)) {
        return issue("Duration values must be whole minutes");
      }
      if (value < min || value > max) {
        return issue(
          integerBoundsMessage("Duration values", min, max, " minutes"),
        );
      }
      return null;
    }
    case "scale": {
      const min = metric.minimumValue;
      const max = metric.maximumValue;
      if (min == null || max == null) {
        return issue("Scale values must be integers between 1 and 10");
      }
      if (!Number.isInteger(value)) {
        return issue("Scale values must be integers");
      }
      if (value < min || value > max) {
        return issue(integerBoundsMessage("Scale values", min, max));
      }
      return null;
    }
  }
}
