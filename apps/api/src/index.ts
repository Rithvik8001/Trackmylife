import { CLIENT_URL, IS_PRODUCTION, PORT } from "./utils/env";
import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import routes from "./routes/route";
import dbConnection from "./database/config/connection";
import ApiError from "./utils/api-error";
import ApiResponse from "./utils/api-response";
import { pruneExpiredSessions } from "./services/session-service";
import type { AppEnv } from "./types/app-env";

const app = new Hono<AppEnv>();

// middlewares
app.use(requestId());
app.use(logger());
app.use(secureHeaders());
app.use(
  `/api/*`,
  cors({
    origin: CLIENT_URL,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: [
      "Location",
      "RateLimit-Limit",
      "RateLimit-Remaining",
      "RateLimit-Reset",
      "Retry-After",
      "X-Request-Id",
    ],
    credentials: true,
    maxAge: 600,
  }),
);

if (!IS_PRODUCTION) {
  app.use(prettyJSON());
}

app.route("/api/v1", routes);

await dbConnection();

const SIX_HOURS = 6 * 60 * 60 * 1000;
const prune = () =>
  pruneExpiredSessions().catch((err) =>
    console.error("session prune failed", err),
  );

prune();
setInterval(prune, SIX_HOURS).unref?.();

app.notFound((c) =>
  c.json(new ApiResponse(404, false, "Route not found"), 404),
);

app.onError((err, c) => {
  if (err instanceof ApiError) {
    for (const [name, value] of Object.entries(err.headers)) {
      c.header(name, value);
    }
    return c.json(
      new ApiResponse(err.statusCode, false, err.message, {
        errors: err.errors,
      }),
      err.statusCode,
    );
  }

  if (err instanceof HTTPException) {
    return c.json(
      new ApiResponse(err.status, false, err.message || "Request rejected"),
      err.status,
    );
  }

  console.error(err);
  return c.json(new ApiResponse(500, false, "Internal server error"), 500);
});

Bun.serve({
  port: PORT,
  fetch: app.fetch,
});

console.log(`server listening on port ${PORT}`);
