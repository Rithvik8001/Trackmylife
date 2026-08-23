import { InferSelectModel } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { usersTable } from "./user";

/**
 * One row per logged-in device. The row is the refresh-token family: rotation
 * overwrites `tokenHash` in place, so revoking the row invalidates every token
 * ever minted in the chain (RFC 9700 §4.14.2).
 */
export const sessionsTable = sqliteTable(
  `sessions`,
  {
    sessionId: text(`session_id`)
      .notNull()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    userId: text(`user_id`)
      .notNull()
      .references(() => usersTable.userId, { onDelete: `cascade` }),

    tokenHash: text(`token_hash`).notNull(),

    previousTokenHash: text(`previous_token_hash`),
    previousTokenExpiresAt: integer(`previous_token_expires_at`, {
      mode: `timestamp`,
    }),

    expiresAt: integer(`expires_at`, { mode: `timestamp` }).notNull(),
    absoluteExpiresAt: integer(`absolute_expires_at`, {
      mode: `timestamp`,
    }).notNull(),

    revokedAt: integer(`revoked_at`, { mode: `timestamp` }),
    revokedReason: text(`revoked_reason`),
    rotationCount: integer(`rotation_count`).notNull().default(0),

    userAgent: text(`user_agent`),
    ipAddress: text(`ip_address`),

    createdAt: integer(`created_at`, { mode: `timestamp` })
      .notNull()
      .$defaultFn(() => new Date()),
    lastUsedAt: integer(`last_used_at`, { mode: `timestamp` })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index(`sessions_user_id_idx`).on(table.userId),
    index(`sessions_expires_at_idx`).on(table.expiresAt),
  ],
);

export type Session = InferSelectModel<typeof sessionsTable>;

export const REVOKE_REASON = {
  LOGOUT: `logout`,
  LOGOUT_ALL: `logout_all`,
  TOKEN_REUSE_DETECTED: `token_reuse_detected`,
  SESSION_LIMIT: `session_limit_exceeded`,
  EXPIRED: `expired`,
} as const;

export type RevokeReason = (typeof REVOKE_REASON)[keyof typeof REVOKE_REASON];
