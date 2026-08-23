import type { MiddlewareHandler } from "hono";
import ApiError from "../utils/api-error";

const SAFE_METHODS = /^(GET|HEAD|OPTIONS)$/;

/**
 * Defence in depth only — SameSite=Strict already stops a browser attaching the
 * refresh cookie to a cross-site request.
 *
 * Hono's built-in `csrf()` is unused because it keys off the content-type and
 * rejects any POST without one, which breaks `/refresh` for non-browser
 * clients. CSRF is a browser-only attack, so this checks the browser's own
 * signals instead: `Sec-Fetch-Site` (unforgeable by page script) first, then
 * `Origin`. Neither header present means the caller is not a browser making a
 * cross-site request, so it cannot be riding a victim's ambient cookies.
 */
export function csrfGuard(allowedOrigins: string[]): MiddlewareHandler {
  const allowed = new Set(allowedOrigins);

  return async (c, next) => {
    if (SAFE_METHODS.test(c.req.method)) {
      return next();
    }

    const secFetchSite = c.req.header("sec-fetch-site");
    if (secFetchSite) {
      if (secFetchSite === "cross-site") {
        throw new ApiError(403, "Cross-site request rejected");
      }
      return next();
    }

    const origin = c.req.header("origin");
    if (origin && !allowed.has(origin)) {
      throw new ApiError(403, "Cross-site request rejected");
    }

    await next();
  };
}
