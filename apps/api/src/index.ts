import { CLIENT_URL, PORT } from "./utils/env";
import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import routes from "./routes/route";
import dbConnection from "./database/config/connection";
import ApiError from "./utils/api-error";
import ApiResponse from "./utils/api-response";

const app = new Hono();

// middlewares
app.use(logger());
app.use(
  `/api/*`,
  cors({
    origin: CLIENT_URL,
    credentials: true,
  }),
);

app.use(prettyJSON());

app.route("/api/v1", routes);

await dbConnection();

app.onError((err, c) => {
  if (err instanceof ApiError) {
    return c.json(
      new ApiResponse(err.statusCode, false, err.message, {
        errors: err.errors,
      }),
      err.statusCode,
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
