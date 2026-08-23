import { Hono } from "hono";
import authRouter from "./auth/auth";
import type { AppEnv } from "../types/app-env";

const app = new Hono<AppEnv>();

app.route(`/auth`, authRouter);

export default app;
