import { Hono } from "hono";
import authRouter from "./auth/auth";
import dailyCheckinsRouter from "./daily-checkins/daily-checkins";
import type { AppEnv } from "../types/app-env";

const app = new Hono<AppEnv>();

app.route(`/auth`, authRouter);
app.route(`/daily-checkins`, dailyCheckinsRouter);

export default app;
