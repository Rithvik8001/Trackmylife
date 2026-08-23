import { CLIENT_URL, PORT } from "./utils/env";
import { Hono } from "hono";
import { prettyJSON } from "hono/pretty-json";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import authRouter from "./routes/auth/route";
import dbConnection from "./database/config/connection";
import ApiError from "./utils/api-error";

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

app.route("/api/auth", authRouter);

await dbConnection();

app.onError((err, c) => {
  if (err instanceof ApiError) {
    return c.json(
      { success: false, message: err.message, errors: err.errors },
      err.statusCode as 400,
    );
  }
  console.error(err);
  return c.json({ success: false, message: `Internal server error` }, 500);
});

Bun.serve({
  port: PORT,
  fetch: app.fetch,
});

console.log(`server listening on port ${PORT}`);
