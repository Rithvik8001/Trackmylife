import type { ContentfulStatusCode } from "hono/utils/http-status";

export default class ApiError extends Error {
  statusCode: ContentfulStatusCode;
  errors: {
    path: string;
    message: string;
  }[];

  constructor(
    statusCode: ContentfulStatusCode,
    message: string,
    errors: { path: string; message: string }[] = [],
  ) {
    super(message);
    ((this.statusCode = statusCode), (this.errors = errors));
  }
}
