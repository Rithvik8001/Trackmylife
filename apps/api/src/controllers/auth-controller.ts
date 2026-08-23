import type { Context } from "hono";
import ApiResponse from "../utils/api-response";
import { getRequestContext } from "../utils/request-context";
import {
  clearRefreshCookie,
  getRefreshCookie,
  setRefreshCookie,
} from "../utils/cookies";
import {
  authenticateUser,
  getUserProfile,
  getUserSessions,
  logout,
  logoutEverywhere,
  refreshSession,
  registerUser,
  type AuthSession,
} from "../services/auth-service";
import type { AppEnv, ValidatedContext } from "../types/app-env";
import type { Login, Signup } from "../validations/auth";

type AuthedContext = Context<AppEnv>;

function issueSession(c: Context, session: AuthSession) {
  setRefreshCookie(c, session.refreshToken, session.refreshExpiresAt);

  return {
    user: session.user,
    accessToken: session.accessToken,
    tokenType: session.tokenType,
    expiresIn: session.expiresIn,
  };
}

export async function signup(c: ValidatedContext<Signup>) {
  const session = await registerUser(c.req.valid("json"), getRequestContext(c));

  return c.json(
    new ApiResponse(
      201,
      true,
      "Account created successfully",
      issueSession(c, session),
    ),
    201,
  );
}

export async function login(c: ValidatedContext<Login>) {
  const session = await authenticateUser(
    c.req.valid("json"),
    getRequestContext(c),
  );

  return c.json(
    new ApiResponse(
      200,
      true,
      "Logged in successfully",
      issueSession(c, session),
    ),
    200,
  );
}

export async function refresh(c: AuthedContext) {
  try {
    const session = await refreshSession(
      getRefreshCookie(c),
      getRequestContext(c),
    );
    setRefreshCookie(c, session.refreshToken, session.refreshExpiresAt);

    return c.json(
      new ApiResponse(200, true, "Session refreshed", {
        accessToken: session.accessToken,
        tokenType: session.tokenType,
        expiresIn: session.expiresIn,
      }),
      200,
    );
  } catch (err) {
    // 409 means a parallel refresh won the race and the existing cookie is
    // still valid, so only a real failure clears it.
    if (!(
      err instanceof Error &&
      "statusCode" in err &&
      err.statusCode === 409
    )) {
      clearRefreshCookie(c);
    }
    throw err;
  }
}

export async function logoutCurrent(c: AuthedContext) {
  await logout(getRefreshCookie(c));
  clearRefreshCookie(c);

  return c.json(new ApiResponse(200, true, "Logged out successfully"), 200);
}

export async function logoutAll(c: AuthedContext) {
  const revokedSessions = await logoutEverywhere(c.get("auth").userId);
  clearRefreshCookie(c);

  return c.json(
    new ApiResponse(200, true, "Logged out of all devices", {
      revokedSessions,
    }),
    200,
  );
}

export async function listSessions(c: AuthedContext) {
  const { userId, sessionId } = c.get("auth");
  const sessions = await getUserSessions(userId);

  return c.json(
    new ApiResponse(200, true, "Active sessions", {
      sessions: sessions.map((session) => ({
        sessionId: session.sessionId,
        current: session.sessionId === sessionId,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        lastUsedAt: session.lastUsedAt,
        expiresAt: session.expiresAt,
      })),
    }),
    200,
  );
}

export async function me(c: AuthedContext) {
  const user = await getUserProfile(c.get("auth").userId);

  return c.json(new ApiResponse(200, true, "Current user", { user }), 200);
}
