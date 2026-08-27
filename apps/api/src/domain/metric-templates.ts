export const METRIC_TEMPLATE_VERSION = 1;
export const MAX_ACTIVE_METRICS = 25;
export const COUNT_LIMIT = 1_000_000_000;
export const DECIMAL_LIMIT = 1_000_000_000_000;

export const METRIC_VALUE_TYPES = [
  "count",
  "decimal",
  "duration",
  "scale",
] as const;

export const METRIC_CATEGORIES = [
  "activity",
  "recovery",
  "nutrition",
  "wellness",
  "digital_wellbeing",
  "productivity",
  "lifestyle",
  "custom",
] as const;

export type MetricValueType = (typeof METRIC_VALUE_TYPES)[number];
export type MetricCategory = (typeof METRIC_CATEGORIES)[number];

export type MetricTemplate = {
  templateKey: string;
  name: string;
  description: string;
  category: Exclude<MetricCategory, "custom">;
  valueType: MetricValueType;
  unit: string | null;
  minimumValue: number;
  maximumValue: number;
  decimalPlaces: number;
};

export const METRIC_TEMPLATES = [
  {
    templateKey: "sleep_duration",
    name: "Sleep",
    description: "Total time spent sleeping during the day.",
    category: "recovery",
    valueType: "duration",
    unit: "minutes",
    minimumValue: 0,
    maximumValue: 1440,
    decimalPlaces: 0,
  },
  {
    templateKey: "exercise_duration",
    name: "Exercise",
    description: "Total time spent exercising during the day.",
    category: "activity",
    valueType: "duration",
    unit: "minutes",
    minimumValue: 0,
    maximumValue: 1440,
    decimalPlaces: 0,
  },
  {
    templateKey: "steps",
    name: "Steps",
    description: "Total steps taken during the day.",
    category: "activity",
    valueType: "count",
    unit: "steps",
    minimumValue: 0,
    maximumValue: 1_000_000,
    decimalPlaces: 0,
  },
  {
    templateKey: "energy_level",
    name: "Energy level",
    description: "Self-reported energy level from 1 to 5.",
    category: "wellness",
    valueType: "scale",
    unit: null,
    minimumValue: 1,
    maximumValue: 5,
    decimalPlaces: 0,
  },
  {
    templateKey: "water_intake",
    name: "Water intake",
    description: "Total water consumed during the day.",
    category: "nutrition",
    valueType: "count",
    unit: "milliliters",
    minimumValue: 0,
    maximumValue: 100_000,
    decimalPlaces: 0,
  },
  {
    templateKey: "mindfulness_duration",
    name: "Mindfulness",
    description: "Total time spent on mindfulness or meditation.",
    category: "wellness",
    valueType: "duration",
    unit: "minutes",
    minimumValue: 0,
    maximumValue: 1440,
    decimalPlaces: 0,
  },
  {
    templateKey: "screen_time",
    name: "Screen time",
    description: "Total personal screen time during the day.",
    category: "digital_wellbeing",
    valueType: "duration",
    unit: "minutes",
    minimumValue: 0,
    maximumValue: 1440,
    decimalPlaces: 0,
  },
  {
    templateKey: "focused_work",
    name: "Focused work",
    description: "Total time spent doing focused work or study.",
    category: "productivity",
    valueType: "duration",
    unit: "minutes",
    minimumValue: 0,
    maximumValue: 1440,
    decimalPlaces: 0,
  },
  {
    templateKey: "stress_level",
    name: "Stress level",
    description: "Self-reported stress level from 1 to 5.",
    category: "wellness",
    valueType: "scale",
    unit: null,
    minimumValue: 1,
    maximumValue: 5,
    decimalPlaces: 0,
  },
  {
    templateKey: "outdoor_time",
    name: "Outdoor time",
    description: "Total time spent outdoors during the day.",
    category: "lifestyle",
    valueType: "duration",
    unit: "minutes",
    minimumValue: 0,
    maximumValue: 1440,
    decimalPlaces: 0,
  },
] as const satisfies readonly MetricTemplate[];

const templatesByKey = new Map<string, MetricTemplate>(
  METRIC_TEMPLATES.map((template) => [template.templateKey, template]),
);

export function getMetricTemplate(templateKey: string) {
  return templatesByKey.get(templateKey);
}

export function normalizeMetricName(name: string) {
  const displayName = name.normalize("NFKC").trim().replace(/\s+/gu, " ");
  return {
    name: displayName,
    normalizedName: displayName.toLocaleLowerCase("en-US"),
  };
}

export function normalizeMetricUnit(unit: string) {
  return unit.normalize("NFKC").trim().replace(/\s+/gu, " ");
}
