import type { Context } from "hono";
import { getConnInfo } from "hono/bun";
import { TRUST_PROXY } from "./env";

export type RequestContext = {
  ipAddress: string | null;
  userAgent: string | null;
};

// X-Forwarded-For is client-supplied unless a proxy you control overwrites it,
// so trusting it on a directly-exposed server lets anyone forge their own IP
// and walk past the rate limiter.
export function getClientIp(c: Context): string | null {
  if (TRUST_PROXY) {
    const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    if (forwarded) {
      return forwarded;
    }
    const realIp = c.req.header("x-real-ip")?.trim();
    if (realIp) {
      return realIp;
    }
  }

  try {
    return getConnInfo(c).remote.address ?? null;
  } catch {
    return null;
  }
}

export function getRequestContext(c: Context): RequestContext {
  const userAgent = c.req.header("user-agent");
  return {
    ipAddress: getClientIp(c),
    userAgent: userAgent ? userAgent.slice(0, 256) : null,
  };
}
