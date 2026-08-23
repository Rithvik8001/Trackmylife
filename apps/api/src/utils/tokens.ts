import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify, errors as joseErrors } from "jose";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_AUDIENCE,
  JWT_ISSUER,
  JWT_SECRET,
} from "./env";

const signingKey = new TextEncoder().encode(JWT_SECRET);
const ACCESS_TOKEN_ALG = "HS256";
const ACCESS_TOKEN_TYPE = "access";
const REFRESH_SECRET_BYTES = 32;

export type AccessTokenClaims = {
  sub: string;
  sid: string;
  jti: string;
};

export type IssuedAccessToken = {
  token: string;
  expiresIn: number;
  expiresAt: Date;
};

export class InvalidAccessTokenError extends Error {}

export async function signAccessToken(
  userId: string,
  sessionId: string,
): Promise<IssuedAccessToken> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAtSeconds = issuedAt + ACCESS_TOKEN_TTL_SECONDS;

  const token = await new SignJWT({ sid: sessionId, typ: ACCESS_TOKEN_TYPE })
    .setProtectedHeader({ alg: ACCESS_TOKEN_ALG, typ: "JWT" })
    .setSubject(userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setJti(randomBytes(16).toString("hex"))
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAtSeconds)
    .sign(signingKey);

  return {
    token,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    expiresAt: new Date(expiresAtSeconds * 1000),
  };
}

export async function verifyAccessToken(
  token: string,
): Promise<AccessTokenClaims> {
  try {
    // Pinning `algorithms` is what stops an attacker swapping alg to "none",
    // or to an asymmetric one whose public key we would treat as an HMAC key.
    const { payload } = await jwtVerify(token, signingKey, {
      algorithms: [ACCESS_TOKEN_ALG],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      clockTolerance: 5,
      requiredClaims: ["sub", "jti", "iat", "exp"],
    });

    if (payload.typ !== ACCESS_TOKEN_TYPE) {
      throw new InvalidAccessTokenError("Not an access token");
    }
    if (typeof payload.sid !== "string" || !payload.sid) {
      throw new InvalidAccessTokenError("Missing session claim");
    }

    return {
      sub: payload.sub as string,
      sid: payload.sid,
      jti: payload.jti as string,
    };
  } catch (err) {
    if (err instanceof InvalidAccessTokenError) {
      throw err;
    }
    if (err instanceof joseErrors.JOSEError) {
      throw new InvalidAccessTokenError(err.code);
    }
    throw err;
  }
}

/**
 * Refresh tokens are opaque rather than JWTs so they can be revoked the instant
 * a theft is detected. The `<sessionId>.<secret>` shape makes lookup a
 * primary-key hit while the suffix carries the entropy that authenticates.
 */
export type RefreshTokenParts = {
  sessionId: string;
  secret: string;
};

export function generateRefreshSecret(): string {
  return randomBytes(REFRESH_SECRET_BYTES).toString("base64url");
}

export function formatRefreshToken(sessionId: string, secret: string): string {
  return `${sessionId}.${secret}`;
}

export function parseRefreshToken(token: string): RefreshTokenParts | null {
  const separator = token.indexOf(".");
  if (separator <= 0 || separator === token.length - 1) {
    return null;
  }
  const sessionId = token.slice(0, separator);
  const secret = token.slice(separator + 1);
  if (sessionId.length > 64 || secret.length > 128) {
    return null;
  }
  return { sessionId, secret };
}

// Plain SHA-256 rather than bcrypt: the input is already CSPRNG output, so
// there is no low-entropy guess for a slow hash to defend against.
export function hashRefreshSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function refreshHashEquals(a: string, b: string | null): boolean {
  if (!b || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}
