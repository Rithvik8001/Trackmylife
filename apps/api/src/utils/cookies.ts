import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { COOKIE_DOMAIN, IS_PRODUCTION } from "./env";

export const REFRESH_COOKIE_NAME = "tml_rt";

// Scoped to the auth routes so the token is not attached to every ordinary API
// call. This is also why the `__Host-` prefix is unused: it would force Path=/.
export const REFRESH_COOKIE_PATH = "/api/v1/auth";

function baseCookieOptions() {
  return {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "Strict" as const,
    path: REFRESH_COOKIE_PATH,
    domain: COOKIE_DOMAIN,
  };
}

export function setRefreshCookie(
  c: Context,
  token: string,
  expiresAt: Date,
): void {
  setCookie(c, REFRESH_COOKIE_NAME, token, {
    ...baseCookieOptions(),
    maxAge: Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  });
}

export function getRefreshCookie(c: Context): string | undefined {
  return getCookie(c, REFRESH_COOKIE_NAME);
}

export function clearRefreshCookie(c: Context): void {
  deleteCookie(c, REFRESH_COOKIE_NAME, baseCookieOptions());
}
