import { describe, expect, test } from "bun:test";
import {
  COUNT_LIMIT,
  DECIMAL_LIMIT,
} from "./metric-templates";
import {
  assertMetricValue,
  type MetricValueDefinition,
} from "./metric-value";

function definition(
  overrides: Partial<MetricValueDefinition> &
    Pick<MetricValueDefinition, "valueType">,
): MetricValueDefinition {
  return {
    minimumValue: null,
    maximumValue: null,
    decimalPlaces: 0,
    ...overrides,
  };
}

describe("assertMetricValue", () => {
  test("rejects non-finite numbers", () => {
    const metric = definition({ valueType: "decimal", decimalPlaces: 2 });
    expect(assertMetricValue(metric, Number.NaN)?.message).toBe(
      "Value must be a finite number",
    );
    expect(assertMetricValue(metric, Number.POSITIVE_INFINITY)?.message).toBe(
      "Value must be a finite number",
    );
  });

  describe("count", () => {
    const unbounded = definition({ valueType: "count" });
    const bounded = definition({
      valueType: "count",
      minimumValue: 2,
      maximumValue: 10,
    });

    test("accepts integers within default and custom bounds", () => {
      expect(assertMetricValue(unbounded, 0)).toBeNull();
      expect(assertMetricValue(unbounded, COUNT_LIMIT)).toBeNull();
      expect(assertMetricValue(bounded, 2)).toBeNull();
      expect(assertMetricValue(bounded, 10)).toBeNull();
    });

    test("rejects fractions and out-of-range values", () => {
      expect(assertMetricValue(unbounded, 1.5)?.message).toBe(
        "Count values must be integers",
      );
      expect(assertMetricValue(unbounded, -1)?.message).toBe(
        `Count values must be between 0 and ${COUNT_LIMIT}`,
      );
      expect(assertMetricValue(bounded, 1)?.message).toBe(
        "Count values must be between 2 and 10",
      );
      expect(assertMetricValue(bounded, 11)?.message).toBe(
        "Count values must be between 2 and 10",
      );
    });
  });

  describe("decimal", () => {
    const twoPlaces = definition({
      valueType: "decimal",
      decimalPlaces: 2,
      minimumValue: -10,
      maximumValue: 10,
    });
    const unbounded = definition({ valueType: "decimal", decimalPlaces: 3 });

    test("accepts values within bounds and precision", () => {
      expect(assertMetricValue(twoPlaces, 1.5)).toBeNull();
      expect(assertMetricValue(twoPlaces, -10)).toBeNull();
      expect(assertMetricValue(twoPlaces, 1.25)).toBeNull();
      expect(assertMetricValue(unbounded, DECIMAL_LIMIT)).toBeNull();
    });

    test("rejects extra fractional digits and out-of-range values", () => {
      expect(assertMetricValue(twoPlaces, 1.234)?.message).toBe(
        "Decimal values cannot have more than 2 decimal places",
      );
      expect(assertMetricValue(twoPlaces, 10.01)?.message).toBe(
        "Decimal values must be between -10 and 10",
      );
      expect(assertMetricValue(unbounded, DECIMAL_LIMIT + 1)?.message).toBe(
        `Decimal values must be between -${DECIMAL_LIMIT} and ${DECIMAL_LIMIT}`,
      );
    });
  });

  describe("duration", () => {
    const metric = definition({
      valueType: "duration",
      minimumValue: 0,
      maximumValue: 1440,
    });

    test("accepts whole minutes in range", () => {
      expect(assertMetricValue(metric, 0)).toBeNull();
      expect(assertMetricValue(metric, 1440)).toBeNull();
      expect(assertMetricValue(metric, 90)).toBeNull();
    });

    test("rejects fractions and out-of-range minutes", () => {
      expect(assertMetricValue(metric, 1.5)?.message).toBe(
        "Duration values must be whole minutes",
      );
      expect(assertMetricValue(metric, -1)?.message).toBe(
        "Duration values must be between 0 and 1440 minutes",
      );
      expect(assertMetricValue(metric, 1441)?.message).toBe(
        "Duration values must be between 0 and 1440 minutes",
      );
    });
  });

  describe("scale", () => {
    const metric = definition({
      valueType: "scale",
      minimumValue: 1,
      maximumValue: 5,
    });

    test("accepts integers within the scale", () => {
      expect(assertMetricValue(metric, 1)).toBeNull();
      expect(assertMetricValue(metric, 5)).toBeNull();
    });

    test("rejects fractions, missing bounds, and out-of-range values", () => {
      expect(assertMetricValue(metric, 2.5)?.message).toBe(
        "Scale values must be integers",
      );
      expect(assertMetricValue(metric, 0)?.message).toBe(
        "Scale values must be between 1 and 5",
      );
      expect(
        assertMetricValue(definition({ valueType: "scale" }), 3)?.message,
      ).toBe("Scale values must be integers between 1 and 10");
    });
  });
});
