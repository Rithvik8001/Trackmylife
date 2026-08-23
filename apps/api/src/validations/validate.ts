import ApiError from "../utils/api-error";

type ValidationResult = {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
};

export function validationHook(result: ValidationResult) {
  if (!result.success && result.error) {
    throw new ApiError(
      400,
      "Validation failed",
      result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
}
