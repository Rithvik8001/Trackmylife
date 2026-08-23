import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { zValidator } from "@hono/zod-validator";
import { loginSchema, signupSchema } from "../../validations/auth";
import { validationHook } from "../../validations/validate";
import { csrfGuard } from "../../middlewares/csrf-guard";
import { rateLimitByIp } from "../../middlewares/rate-limit";
import { requireAuth } from "../../middlewares/require-auth";
import * as authController from "../../controllers/auth-controller";
import { CLIENT_URL } from "../../utils/env";
import type { AppEnv } from "../../types/app-env";

const authRouter = new Hono<AppEnv>();
const MINUTE = 60 * 1000;

authRouter.use("*", csrfGuard([CLIENT_URL]));
authRouter.use("*", bodyLimit({ maxSize: 8 * 1024 }));

authRouter.post(
  `/signup`,
  rateLimitByIp({ name: "signup", limit: 10, windowMs: 60 * MINUTE }),
  zValidator("json", signupSchema, validationHook),
  authController.signup,
);

authRouter.post(
  `/login`,
  rateLimitByIp({ name: "login", limit: 30, windowMs: 15 * MINUTE }),
  zValidator("json", loginSchema, validationHook),
  authController.login,
);

authRouter.post(
  `/refresh`,
  rateLimitByIp({ name: "refresh", limit: 120, windowMs: 15 * MINUTE }),
  authController.refresh,
);

authRouter.post(`/logout`, authController.logoutCurrent);
authRouter.post(`/logout-all`, requireAuth, authController.logoutAll);
authRouter.get(`/sessions`, requireAuth, authController.listSessions);
authRouter.get(`/me`, requireAuth, authController.me);

export default authRouter;
