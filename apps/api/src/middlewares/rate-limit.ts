import type { MiddlewareHandler } from "hono";
import { rateLimitStore, tooManyRequests } from "../services/rate-limit-store";
import { getClientIp } from "../utils/request-context";
import type { AppEnv } from "../types/app-env";

type RateLimitOptions = {
  name: string;
  limit: number;
  windowMs: number;
};

export function rateLimitByIp(options: RateLimitOptions): MiddlewareHandler {
  return async (c, next) => {
    const ip = getClientIp(c) ?? "unknown";
    const result = await rateLimitStore.hit(
      `${options.name}:ip:${ip}`,
      options.limit,
      options.windowMs,
    );

    c.header("RateLimit-Limit", String(result.limit));
    c.header("RateLimit-Remaining", String(result.remaining));

    if (!result.allowed) {
      throw tooManyRequests(result);
    }

    await next();
  };
}

/**
 * Authenticated routes are limited by account rather than IP address. Several
 * users can legitimately share one IP, while one user can switch networks.
 * Register this after requireAuth so the verified user ID is available.
 */
export function rateLimitByUser(
  options: RateLimitOptions,
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const result = await rateLimitStore.hit(
      `${options.name}:user:${c.get("auth").userId}`,
      options.limit,
      options.windowMs,
    );

    c.header("RateLimit-Limit", String(result.limit));
    c.header("RateLimit-Remaining", String(result.remaining));
    c.header("RateLimit-Reset", String(result.retryAfterSeconds));

    if (!result.allowed) {
      throw tooManyRequests(result);
    }

    await next();
  };
}
