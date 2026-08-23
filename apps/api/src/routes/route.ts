import { Hono } from "hono";
import authRouter from "./auth/auth";

const app = new Hono();

app.route(`/auth`, authRouter);

export default app;
