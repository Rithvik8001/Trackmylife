import { createMiddleware } from "hono/factory";
import ApiError from "../utils/api-error";
import { InvalidAccessTokenError, verifyAccessToken } from "../utils/tokens";
import type { AppEnv } from "../types/app-env";

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const [scheme, token] = (c.req.header("authorization") ?? "").split(" ");

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw new ApiError(401, "Authentication required");
  }

  try {
    const claims = await verifyAccessToken(token);
    c.set("auth", { userId: claims.sub, sessionId: claims.sid });
  } catch (err) {
    if (err instanceof InvalidAccessTokenError) {
      throw new ApiError(401, "Invalid or expired access token", [], {
        "WWW-Authenticate": `Bearer error="invalid_token"`,
      });
    }
    throw err;
  }

  await next();
});
