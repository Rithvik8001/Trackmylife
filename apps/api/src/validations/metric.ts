import { z } from "zod";
import {
  normalizeMetricName,
  normalizeMetricUnit,
} from "../domain/metric-templates";

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/u;
const COUNT_LIMIT = 1_000_000_000;
const DECIMAL_LIMIT = 1_000_000_000_000;

const metricNameSchema = z
  .string()
  .transform(normalizeMetricName)
  .refine(({ name }) => name.length > 0, "Name is required")
  .refine(({ name }) => name.length <= 80, "Name cannot exceed 80 characters")
  .refine(
    ({ name }) => !CONTROL_CHARACTERS.test(name),
    "Name cannot contain control characters",
  )
  .transform(({ name }) => name);

const metricUnitSchema = z
  .string()
  .transform(normalizeMetricUnit)
  .refine((unit) => unit.length > 0, "Unit cannot be empty")
  .refine((unit) => unit.length <= 24, "Unit cannot exceed 24 characters")
  .refine(
    (unit) => !CONTROL_CHARACTERS.test(unit),
    "Unit cannot contain control characters",
  )
  .nullable()
  .optional();

const predefinedMetricSchema = z
  .object({
    kind: z.literal("predefined"),
    templateKey: z.string().trim().min(1).max(64),
  })
  .strict();

const customMetricSchema = z
  .object({
    kind: z.literal("custom"),
    name: metricNameSchema,
    valueType: z.enum(["count", "decimal", "duration", "scale"]),
    unit: metricUnitSchema,
    minimumValue: z.number().finite().nullable().optional(),
    maximumValue: z.number().finite().nullable().optional(),
    decimalPlaces: z.number().int().nullable().optional(),
  })
  .strict()
  .superRefine((input, context) => {
    const addIssue = (path: keyof typeof input, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });
    const has = (field: keyof typeof input) => Object.hasOwn(input, field);
    const { minimumValue, maximumValue } = input;

    if (
      minimumValue != null &&
      maximumValue != null &&
      minimumValue >= maximumValue
    ) {
      addIssue(
        "maximumValue",
        "Maximum value must be greater than minimum value",
      );
    }

    if (input.valueType === "count") {
      for (const [field, value] of [
        ["minimumValue", minimumValue],
        ["maximumValue", maximumValue],
      ] as const) {
        if (
          value != null &&
          (!Number.isInteger(value) || value < 0 || value > COUNT_LIMIT)
        ) {
          addIssue(
            field,
            `Count bounds must be integers between 0 and ${COUNT_LIMIT}`,
          );
        }
      }
      if (has("decimalPlaces")) {
        addIssue("decimalPlaces", "Count metrics do not use decimal places");
      }
      return;
    }

    if (input.valueType === "decimal") {
      for (const [field, value] of [
        ["minimumValue", minimumValue],
        ["maximumValue", maximumValue],
      ] as const) {
        if (value != null && Math.abs(value) > DECIMAL_LIMIT) {
          addIssue(
            field,
            `Decimal bounds must be between -${DECIMAL_LIMIT} and ${DECIMAL_LIMIT}`,
          );
        }
      }
      if (
        input.decimalPlaces != null &&
        (input.decimalPlaces < 0 || input.decimalPlaces > 3)
      ) {
        addIssue("decimalPlaces", "Decimal places must be between 0 and 3");
      }
      return;
    }

    if (input.valueType === "duration") {
      for (const field of [
        "unit",
        "minimumValue",
        "maximumValue",
        "decimalPlaces",
      ] as const) {
        if (has(field)) {
          addIssue(field, "Duration metrics use fixed minute configuration");
        }
      }
      return;
    }

    for (const [field, value] of [
      ["minimumValue", minimumValue],
      ["maximumValue", maximumValue],
    ] as const) {
      if (value == null) {
        addIssue(field, "Scale metrics require this value");
      } else if (!Number.isInteger(value) || value < 1 || value > 10) {
        addIssue(field, "Scale bounds must be integers between 1 and 10");
      }
    }
    for (const field of ["unit", "decimalPlaces"] as const) {
      if (has(field)) {
        addIssue(field, "Scale metrics do not use this field");
      }
    }
  });

export const createMetricSchema = z.discriminatedUnion("kind", [
  predefinedMetricSchema,
  customMetricSchema,
]);

export const getMetricsQuerySchema = z.object({}).strict();

type ParsedMetricInput = z.infer<typeof createMetricSchema>;

export type CreateMetricInput =
  | Extract<ParsedMetricInput, { kind: "predefined" }>
  | (Extract<ParsedMetricInput, { kind: "custom" }> &
      (
        | { valueType: "count" }
        | { valueType: "decimal" }
        | { valueType: "duration" }
        | {
            valueType: "scale";
            minimumValue: number;
            maximumValue: number;
          }
      ));

export type GetMetricsQuery = z.infer<typeof getMetricsQuerySchema>;
