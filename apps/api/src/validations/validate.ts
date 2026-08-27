import ApiError from "../utils/api-error";

type ValidationResult = {
  success: boolean;
  error?: {
    issues: {
      code?: string;
      keys?: string[];
      path: PropertyKey[];
      message: string;
    }[];
  };
};

export function validationHook(result: ValidationResult) {
  if (!result.success && result.error) {
    throw new ApiError(
      400,
      "Validation failed",
      result.error.issues.flatMap((issue) => {
        if (issue.code === "unrecognized_keys" && issue.keys?.length) {
          return issue.keys.map((key) => ({
            path: [...issue.path, key].join("."),
            message: "Unknown field",
          }));
        }

        return [{ path: issue.path.join("."), message: issue.message }];
      }),
    );
  }
}
