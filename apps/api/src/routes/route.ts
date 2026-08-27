import { Hono } from "hono";
import authRouter from "./auth/auth";
import dailyCheckinsRouter from "./daily-checkins/daily-checkins";
import metricsRouter from "./metrics/metrics";
import type { AppEnv } from "../types/app-env";

const app = new Hono<AppEnv>();

app.route(`/auth`, authRouter);
app.route(`/daily-checkins`, dailyCheckinsRouter);
app.route(`/metrics`, metricsRouter);

export default app;
