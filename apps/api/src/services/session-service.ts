import { and, asc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "../database/config/connection";
import {
  REVOKE_REASON,
  sessionsTable,
  type RevokeReason,
  type Session,
} from "../database/models/session";
import {
  MAX_ACTIVE_SESSIONS_PER_USER,
  REFRESH_REUSE_LEEWAY_SECONDS,
  SESSION_ABSOLUTE_TTL_SECONDS,
  SESSION_IDLE_TTL_SECONDS,
} from "../utils/env";
import type { RequestContext } from "../utils/request-context";
import {
  formatRefreshToken,
  generateRefreshSecret,
  hashRefreshSecret,
  parseRefreshToken,
  refreshHashEquals,
} from "../utils/tokens";

const ROTATION_ATTEMPTS = 5;

export type IssuedRefreshToken = {
  session: Session;
  refreshToken: string;
};

export type RefreshFailureReason =
  | "malformed"
  | "unknown_session"
  | "revoked"
  | "expired"
  | "reuse_detected"
  | "race_lost";

export class RefreshTokenError extends Error {
  reason: RefreshFailureReason;

  constructor(reason: RefreshFailureReason) {
    super(reason);
    this.reason = reason;
  }
}

function secondsFromNow(now: Date, seconds: number): Date {
  return new Date(now.getTime() + seconds * 1000);
}

function earliest(a: Date, b: Date): Date {
  return a < b ? a : b;
}

// In a real deployment this belongs in a SIEM, not stdout.
function auditLog(event: string, fields: Record<string, unknown>): void {
  console.warn(`[security] ${event}`, JSON.stringify(fields));
}

/**
 * Caps concurrent devices by revoking the least recently used sessions.
 * Without it, a long-running credential-stuffing campaign accumulates an
 * unbounded number of live refresh tokens for one account.
 */
async function enforceSessionLimit(userId: string, now: Date): Promise<void> {
  const active = await db
    .select({ sessionId: sessionsTable.sessionId })
    .from(sessionsTable)
    .where(
      and(
        eq(sessionsTable.userId, userId),
        isNull(sessionsTable.revokedAt),
        gt(sessionsTable.expiresAt, now),
      ),
    )
    .orderBy(asc(sessionsTable.lastUsedAt));

  const overflow = active.length - (MAX_ACTIVE_SESSIONS_PER_USER - 1);

  for (const session of active.slice(0, Math.max(0, overflow))) {
    await revokeSession(session.sessionId, REVOKE_REASON.SESSION_LIMIT, now);
  }
}

export async function createSession(
  userId: string,
  context: RequestContext,
): Promise<IssuedRefreshToken> {
  const now = new Date();
  await enforceSessionLimit(userId, now);

  const secret = generateRefreshSecret();
  const absoluteExpiresAt = secondsFromNow(now, SESSION_ABSOLUTE_TTL_SECONDS);

  const [session] = await db
    .insert(sessionsTable)
    .values({
      userId,
      tokenHash: hashRefreshSecret(secret),
      expiresAt: earliest(
        secondsFromNow(now, SESSION_IDLE_TTL_SECONDS),
        absoluteExpiresAt,
      ),
      absoluteExpiresAt,
      createdAt: now,
      lastUsedAt: now,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    })
    .returning();

  return {
    session: session!,
    refreshToken: formatRefreshToken(session!.sessionId, secret),
  };
}

export async function revokeSession(
  sessionId: string,
  reason: RevokeReason,
  now: Date = new Date(),
): Promise<void> {
  await db
    .update(sessionsTable)
    .set({
      revokedAt: now,
      revokedReason: reason,
      previousTokenHash: null,
      previousTokenExpiresAt: null,
    })
    .where(
      and(
        eq(sessionsTable.sessionId, sessionId),
        isNull(sessionsTable.revokedAt),
      ),
    );
}

// The session id alone is not proof of ownership: the presented secret must
// still match, so a leaked id cannot be used to sign someone else out.
export async function revokeSessionByToken(
  rawToken: string,
  reason: RevokeReason,
): Promise<boolean> {
  const parts = parseRefreshToken(rawToken);
  if (!parts) {
    return false;
  }

  const presentedHash = hashRefreshSecret(parts.secret);
  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.sessionId, parts.sessionId))
    .limit(1);

  if (!session || session.revokedAt) {
    return false;
  }

  const matches =
    refreshHashEquals(presentedHash, session.tokenHash) ||
    refreshHashEquals(presentedHash, session.previousTokenHash);

  if (!matches) {
    return false;
  }

  await revokeSession(session.sessionId, reason);
  return true;
}

export async function revokeAllUserSessions(
  userId: string,
  reason: RevokeReason,
  exceptSessionId?: string,
): Promise<number> {
  const revoked = await db
    .update(sessionsTable)
    .set({
      revokedAt: new Date(),
      revokedReason: reason,
      previousTokenHash: null,
      previousTokenExpiresAt: null,
    })
    .where(
      and(
        eq(sessionsTable.userId, userId),
        isNull(sessionsTable.revokedAt),
        exceptSessionId
          ? sql`${sessionsTable.sessionId} <> ${exceptSessionId}`
          : undefined,
      ),
    )
    .returning({ sessionId: sessionsTable.sessionId });

  return revoked.length;
}

/**
 * Validates a presented refresh token and rotates it in one shot.
 *
 * Matching neither the current nor the grace hash means the token was replayed
 * after it was already spent, which only happens if a copy leaked — so the
 * whole family is burned (RFC 9700 §4.14.2). The thief and the real user are
 * both logged out, which is the point: a silent theft becomes a visible one.
 *
 * The grace slot always holds the token that *opened* the window, never the one
 * most recently issued. Several tabs waking at once all present the same stale
 * token, so demoting each new token in turn would push their shared token out
 * of the slot and report a theft that never happened.
 */
export async function rotateRefreshToken(
  rawToken: string,
  context: RequestContext,
): Promise<IssuedRefreshToken> {
  const parts = parseRefreshToken(rawToken);
  if (!parts) {
    throw new RefreshTokenError("malformed");
  }

  const presentedHash = hashRefreshSecret(parts.secret);

  for (let attempt = 0; attempt < ROTATION_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      // Jitter so retried requests do not collide again in lockstep.
      await new Promise((resolve) =>
        setTimeout(resolve, Math.floor(Math.random() * 15) + 5),
      );
    }

    const now = new Date();
    const [session] = await db
      .select()
      .from(sessionsTable)
      .where(eq(sessionsTable.sessionId, parts.sessionId))
      .limit(1);

    if (!session) {
      throw new RefreshTokenError("unknown_session");
    }

    if (session.revokedAt) {
      auditLog("refresh_token_used_on_revoked_session", {
        sessionId: session.sessionId,
        userId: session.userId,
        revokedReason: session.revokedReason,
        ipAddress: context.ipAddress,
      });
      throw new RefreshTokenError("revoked");
    }

    if (session.expiresAt <= now || session.absoluteExpiresAt <= now) {
      await revokeSession(session.sessionId, REVOKE_REASON.EXPIRED, now);
      throw new RefreshTokenError("expired");
    }

    const matchesCurrent = refreshHashEquals(presentedHash, session.tokenHash);
    const withinLeeway =
      session.previousTokenExpiresAt !== null &&
      session.previousTokenExpiresAt > now;
    const matchesPrevious =
      withinLeeway &&
      refreshHashEquals(presentedHash, session.previousTokenHash);

    if (!matchesCurrent && !matchesPrevious) {
      await revokeSession(
        session.sessionId,
        REVOKE_REASON.TOKEN_REUSE_DETECTED,
        now,
      );
      auditLog("refresh_token_reuse_detected", {
        sessionId: session.sessionId,
        userId: session.userId,
        rotationCount: session.rotationCount,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
      throw new RefreshTokenError("reuse_detected");
    }

    const nextSecret = generateRefreshSecret();

    const [rotated] = await db
      .update(sessionsTable)
      .set({
        tokenHash: hashRefreshSecret(nextSecret),
        previousTokenHash: matchesCurrent
          ? session.tokenHash
          : session.previousTokenHash,
        previousTokenExpiresAt: matchesCurrent
          ? secondsFromNow(now, REFRESH_REUSE_LEEWAY_SECONDS)
          : session.previousTokenExpiresAt,
        expiresAt: earliest(
          secondsFromNow(now, SESSION_IDLE_TTL_SECONDS),
          session.absoluteExpiresAt,
        ),
        lastUsedAt: now,
        rotationCount: session.rotationCount + 1,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      })
      .where(
        // Compare-and-swap against the exact row state we inspected, so two
        // concurrent refreshes can never both mint a token.
        and(
          eq(sessionsTable.sessionId, session.sessionId),
          isNull(sessionsTable.revokedAt),
          eq(sessionsTable.tokenHash, session.tokenHash),
          eq(sessionsTable.rotationCount, session.rotationCount),
        ),
      )
      .returning();

    if (rotated) {
      return {
        session: rotated,
        refreshToken: formatRefreshToken(rotated.sessionId, nextSecret),
      };
    }
  }

  throw new RefreshTokenError("race_lost");
}

export async function listActiveSessions(userId: string): Promise<Session[]> {
  return db
    .select()
    .from(sessionsTable)
    .where(
      and(
        eq(sessionsTable.userId, userId),
        isNull(sessionsTable.revokedAt),
        gt(sessionsTable.expiresAt, new Date()),
      ),
    )
    .orderBy(asc(sessionsTable.createdAt));
}

// Rows survive a week past expiry so a replay of a recently expired token is
// still recognisable as belonging to a real session.
export async function pruneExpiredSessions(): Promise<number> {
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(sessionsTable)
    .where(
      or(
        lt(sessionsTable.absoluteExpiresAt, cutoff),
        and(
          isNull(sessionsTable.revokedAt),
          lt(sessionsTable.expiresAt, cutoff),
        ),
        lt(sessionsTable.revokedAt, cutoff),
      ),
    )
    .returning({ sessionId: sessionsTable.sessionId });

  return deleted.length;
}
