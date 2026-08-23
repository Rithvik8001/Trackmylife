import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";
import { eq, or, sql } from "drizzle-orm";
import { db } from "../database/config/connection";
import { usersTable } from "../database/models/user";
import { REVOKE_REASON, type Session } from "../database/models/session";
import ApiError from "../utils/api-error";
import { SALT_ROUNDS } from "../utils/env";
import type { RequestContext } from "../utils/request-context";
import { signAccessToken } from "../utils/tokens";
import { rateLimitStore, tooManyRequests } from "./rate-limit-store";
import {
  RefreshTokenError,
  createSession,
  listActiveSessions,
  revokeAllUserSessions,
  revokeSessionByToken,
  rotateRefreshToken,
} from "./session-service";
import type { Login, Signup } from "../validations/auth";

const MINUTE = 60 * 1000;

/**
 * Per-account failure budget, separate from the per-IP one so a password spray
 * distributed across many addresses still trips a limit. Only failures count,
 * so a real user is never throttled by their own successful logins.
 */
const LOGIN_ACCOUNT_LIMIT = 10;
const LOGIN_ACCOUNT_WINDOW_MS = 15 * MINUTE;

// Compared against when the email is unknown so that "no such user" and "wrong
// password" cost the same wall-clock time. Response latency alone would
// otherwise enumerate which addresses have accounts.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  `unmatchable:${randomBytes(24).toString("hex")}`,
  SALT_ROUNDS,
);

const INVALID_CREDENTIALS = "Invalid email or password";

export type PublicUser = {
  userId: string;
  userName: string;
  email: string;
  createdAt: Date;
};

export type AuthSession = {
  user: PublicUser;
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
};

export type RefreshedSession = Omit<AuthSession, "user">;

const publicUserColumns = {
  userId: usersTable.userId,
  userName: usersTable.userName,
  email: usersTable.email,
  createdAt: usersTable.createdAt,
};

/**
 * Drizzle wraps driver errors, so the constraint text lives on `cause` rather
 * than the top-level message.
 */
function uniqueViolationTarget(err: unknown): string | null {
  let current: unknown = err;

  for (let depth = 0; current instanceof Error && depth < 5; depth++) {
    // Matched against the constraint line alone, not the whole error: Drizzle's
    // message echoes the column list and bound params, so a naive search for
    // "email" would match on every insert.
    const match = current.message.match(/UNIQUE constraint failed:([^\n]*)/i);
    if (match) {
      return match[1]!;
    }
    current = current.cause;
  }

  return null;
}

function conflictError(field: "email" | "userName"): ApiError {
  return new ApiError(409, "Signup failed", [
    {
      path: field,
      message:
        field === "email"
          ? "Email is already registered"
          : "Username is already taken",
    },
  ]);
}

async function startSession(
  user: PublicUser,
  context: RequestContext,
): Promise<AuthSession> {
  const { session, refreshToken } = await createSession(user.userId, context);
  const accessToken = await signAccessToken(user.userId, session.sessionId);

  return {
    user,
    accessToken: accessToken.token,
    tokenType: "Bearer",
    expiresIn: accessToken.expiresIn,
    refreshToken,
    refreshExpiresAt: session.expiresAt,
  };
}

export async function registerUser(
  input: Signup,
  context: RequestContext,
): Promise<AuthSession> {
  const { userName, email, password } = input;

  const [taken] = await db
    .select({ email: usersTable.email })
    .from(usersTable)
    .where(
      or(
        sql`lower(${usersTable.userName}) = ${userName.toLowerCase()}`,
        eq(usersTable.email, email),
      ),
    )
    .limit(1);

  if (taken) {
    throw conflictError(taken.email === email ? "email" : "userName");
  }

  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  let user: PublicUser | undefined;
  try {
    [user] = await db
      .insert(usersTable)
      .values({ userName, email, password: hashedPassword })
      .returning(publicUserColumns);
  } catch (err) {
    // Two concurrent signups can both pass the check above and collide on the
    // unique index instead.
    const target = uniqueViolationTarget(err);
    if (target) {
      throw conflictError(/email/i.test(target) ? "email" : "userName");
    }
    throw err;
  }

  return startSession(user!, context);
}

export async function authenticateUser(
  input: Login,
  context: RequestContext,
): Promise<AuthSession> {
  const { email, password } = input;
  const accountKey = `login:account:${email}`;

  const budget = await rateLimitStore.peek(
    accountKey,
    LOGIN_ACCOUNT_LIMIT,
    LOGIN_ACCOUNT_WINDOW_MS,
  );
  if (!budget.allowed) {
    throw tooManyRequests(budget);
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  const passwordMatches = await bcrypt.compare(
    password,
    user?.password ?? DUMMY_PASSWORD_HASH,
  );

  if (!user || !passwordMatches) {
    await rateLimitStore.hit(
      accountKey,
      LOGIN_ACCOUNT_LIMIT,
      LOGIN_ACCOUNT_WINDOW_MS,
    );
    throw new ApiError(401, INVALID_CREDENTIALS);
  }

  await rateLimitStore.reset(accountKey);
  await upgradePasswordHash(user.userId, user.password, password);

  return startSession(
    {
      userId: user.userId,
      userName: user.userName,
      email: user.email,
      createdAt: user.createdAt,
    },
    context,
  );
}

// Login is the only moment the plaintext exists, so it is the only chance to
// re-hash a password still stored at an older, cheaper work factor.
async function upgradePasswordHash(
  userId: string,
  storedHash: string,
  password: string,
): Promise<void> {
  if (bcrypt.getRounds(storedHash) >= SALT_ROUNDS) {
    return;
  }

  try {
    const upgraded = await bcrypt.hash(password, SALT_ROUNDS);
    await db
      .update(usersTable)
      .set({ password: upgraded })
      .where(eq(usersTable.userId, userId));
  } catch (err) {
    // A failed upgrade must never cost the user their login.
    console.error("password rehash failed", err);
  }
}

export async function refreshSession(
  rawToken: string | undefined,
  context: RequestContext,
): Promise<RefreshedSession> {
  if (!rawToken) {
    throw sessionExpiredError();
  }

  try {
    const { session, refreshToken } = await rotateRefreshToken(
      rawToken,
      context,
    );
    const accessToken = await signAccessToken(
      session.userId,
      session.sessionId,
    );

    return {
      accessToken: accessToken.token,
      tokenType: "Bearer",
      expiresIn: accessToken.expiresIn,
      refreshToken,
      refreshExpiresAt: session.expiresAt,
    };
  } catch (err) {
    if (err instanceof RefreshTokenError) {
      if (err.reason === "race_lost") {
        // A parallel request won the rotation and its cookie is still good, so
        // the client should retry rather than be logged out.
        throw new ApiError(409, "Refresh already in progress. Retry.");
      }
      // Reuse, revocation and expiry are reported identically: telling a thief
      // that reuse was detected only teaches them to be quieter next time.
      throw sessionExpiredError();
    }
    throw err;
  }
}

export function sessionExpiredError(): ApiError {
  return new ApiError(401, "Session expired. Please log in again.");
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (rawToken) {
    await revokeSessionByToken(rawToken, REVOKE_REASON.LOGOUT);
  }
}

export async function logoutEverywhere(userId: string): Promise<number> {
  return revokeAllUserSessions(userId, REVOKE_REASON.LOGOUT_ALL);
}

export async function getUserProfile(userId: string): Promise<PublicUser> {
  const [user] = await db
    .select(publicUserColumns)
    .from(usersTable)
    .where(eq(usersTable.userId, userId))
    .limit(1);

  if (!user) {
    // The token verifies but the account is gone.
    throw new ApiError(401, "Authentication required");
  }

  return user;
}

export async function getUserSessions(userId: string): Promise<Session[]> {
  return listActiveSessions(userId);
}
