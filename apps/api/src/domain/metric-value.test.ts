import { describe, expect, test } from "bun:test";
import ApiError from "../utils/api-error";
import {
  COUNT_LIMIT,
  DECIMAL_LIMIT,
  parseMetricValue,
  type MetricValueDefinition,
} from "./metric-value";

function count(
  overrides: Partial<MetricValueDefinition> = {},
): MetricValueDefinition {
  return {
    valueType: "count",
    minimumValue: null,
    maximumValue: null,
    decimalPlaces: 0,
    ...overrides,
  };
}

function decimal(
  overrides: Partial<MetricValueDefinition> = {},
): MetricValueDefinition {
  return {
    valueType: "decimal",
    minimumValue: null,
    maximumValue: null,
    decimalPlaces: 2,
    ...overrides,
  };
}

function duration(
  overrides: Partial<MetricValueDefinition> = {},
): MetricValueDefinition {
  return {
    valueType: "duration",
    minimumValue: 0,
    maximumValue: 1440,
    decimalPlaces: 0,
    ...overrides,
  };
}

function scale(
  overrides: Partial<MetricValueDefinition> = {},
): MetricValueDefinition {
  return {
    valueType: "scale",
    minimumValue: 1,
    maximumValue: 5,
    decimalPlaces: 0,
    ...overrides,
  };
}

function expectValueError(run: () => unknown, message: string, path = "value") {
  try {
    run();
    throw new Error("expected ApiError");
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.statusCode).toBe(400);
    expect(apiError.errors).toEqual([{ path, message }]);
  }
}

describe("parseMetricValue", () => {
  test("rejects non-finite numbers before type checks", () => {
    expectValueError(
      () => parseMetricValue(count(), Number.NaN),
      "Value must be a finite number",
    );
    expectValueError(
      () => parseMetricValue(count(), Number.POSITIVE_INFINITY),
      "Value must be a finite number",
    );
  });

  test("uses a custom error path", () => {
    expectValueError(
      () => parseMetricValue(count(), 1.5, "entries.0.value"),
      "Count must be an integer",
      "entries.0.value",
    );
  });

  describe("count", () => {
    test("accepts integers within the default 0 to 1e9 range", () => {
      expect(parseMetricValue(count(), 0)).toBe(0);
      expect(parseMetricValue(count(), COUNT_LIMIT)).toBe(COUNT_LIMIT);
    });

    test("rejects non-integers", () => {
      expectValueError(
        () => parseMetricValue(count(), 1.5),
        "Count must be an integer",
      );
    });

    test("rejects values outside default bounds", () => {
      expectValueError(
        () => parseMetricValue(count(), -1),
        `Count must be between 0 and ${COUNT_LIMIT}`,
      );
      expectValueError(
        () => parseMetricValue(count(), COUNT_LIMIT + 1),
        `Count must be between 0 and ${COUNT_LIMIT}`,
      );
    });

    test("enforces definition bounds when set", () => {
      const definition = count({ minimumValue: 2, maximumValue: 10 });
      expect(parseMetricValue(definition, 2)).toBe(2);
      expect(parseMetricValue(definition, 10)).toBe(10);
      expectValueError(
        () => parseMetricValue(definition, 1),
        "Count must be between 2 and 10",
      );
    });
  });

  describe("decimal", () => {
    test("rounds to decimalPlaces", () => {
      expect(parseMetricValue(decimal(), 1.234)).toBe(1.23);
      expect(parseMetricValue(decimal(), 1.235)).toBe(1.24);
      expect(parseMetricValue(decimal({ decimalPlaces: 0 }), 1.6)).toBe(2);
    });

    test("rejects values whose magnitude exceeds the decimal limit", () => {
      expectValueError(
        () => parseMetricValue(decimal(), DECIMAL_LIMIT + 1),
        `Decimal values must be between -${DECIMAL_LIMIT} and ${DECIMAL_LIMIT}`,
      );
      expectValueError(
        () => parseMetricValue(decimal(), -(DECIMAL_LIMIT + 1)),
        `Decimal values must be between -${DECIMAL_LIMIT} and ${DECIMAL_LIMIT}`,
      );
    });

    test("enforces optional bounds after rounding", () => {
      const definition = decimal({ minimumValue: 1, maximumValue: 2 });
      expect(parseMetricValue(definition, 1.004)).toBe(1);
      expectValueError(
        () => parseMetricValue(definition, 0.994),
        "Decimal values must be at least 1",
      );
      expectValueError(
        () => parseMetricValue(definition, 2.006),
        "Decimal values must be at most 2",
      );
    });
  });

  describe("duration", () => {
    test("accepts integer minutes from 0 to 1440", () => {
      expect(parseMetricValue(duration(), 0)).toBe(0);
      expect(parseMetricValue(duration(), 1440)).toBe(1440);
    });

    test("rejects non-integers and out of range values", () => {
      expectValueError(
        () => parseMetricValue(duration(), 30.5),
        "Duration must be an integer",
      );
      expectValueError(
        () => parseMetricValue(duration(), -1),
        "Duration must be between 0 and 1440",
      );
      expectValueError(
        () => parseMetricValue(duration(), 1441),
        "Duration must be between 0 and 1440",
      );
    });
  });

  describe("scale", () => {
    test("accepts integers within the definition bounds", () => {
      expect(parseMetricValue(scale(), 1)).toBe(1);
      expect(parseMetricValue(scale(), 5)).toBe(5);
    });

    test("rejects non-integers and out of range values", () => {
      expectValueError(
        () => parseMetricValue(scale(), 2.5),
        "Scale must be an integer",
      );
      expectValueError(
        () => parseMetricValue(scale(), 0),
        "Scale must be between 1 and 5",
      );
      expectValueError(
        () => parseMetricValue(scale({ minimumValue: 1, maximumValue: 10 }), 11),
        "Scale must be between 1 and 10",
      );
    });
  });
});
