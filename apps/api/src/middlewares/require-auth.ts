import { createMiddleware } from "hono/factory";
import ApiError from "../utils/api-error";
import { InvalidAccessTokenError, verifyAccessToken } from "../utils/tokens";
import type { AppEnv } from "../types/app-env";

/**
 * Verification is purely cryptographic, with no database round trip. That is
 * the trade behind short-lived access tokens: revoking a session kills refresh
 * immediately, while an already-issued access token stays usable until it
 * expires. A route needing instant revocation should check the session row
 * itself rather than making every request pay for the lookup.
 */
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
      // The reason is not echoed back: "expired" vs "bad signature" is useful
      // to an attacker probing the token format.
      throw new ApiError(401, "Invalid or expired access token", [], {
        "WWW-Authenticate": `Bearer error="invalid_token"`,
      });
    }
    throw err;
  }

  await next();
});
