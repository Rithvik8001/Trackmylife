import type { MiddlewareHandler } from "hono";
import { rateLimitStore, tooManyRequests } from "../services/rate-limit-store";
import { getClientIp } from "../utils/request-context";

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
