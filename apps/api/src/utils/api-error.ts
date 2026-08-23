import type { ContentfulStatusCode } from "hono/utils/http-status";

export default class ApiError extends Error {
  statusCode: ContentfulStatusCode;
  errors: {
    path: string;
    message: string;
  }[];
  headers: Record<string, string>;

  constructor(
    statusCode: ContentfulStatusCode,
    message: string,
    errors: { path: string; message: string }[] = [],
    headers: Record<string, string> = {},
  ) {
    super(message);
    ((this.statusCode = statusCode),
      (this.errors = errors),
      (this.headers = headers));
  }
}
