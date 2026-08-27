function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required env: ${key}`);
  }
  return value;
}

function requireEnvNumber(key: string): number {
  const value = requireEnv(key);
  const parsed = Number(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`Env var ${key} must be a number, got "${value}"`);
  }
  return parsed;
}

function optionalEnv(key: string, fallback: string): string {
  return process.env[key] || fallback;
}

function optionalEnvNumber(key: string, fallback: number): number {
  const value = process.env[key];
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  if (Number.isNaN(parsed)) {
    throw new Error(`Env var ${key} must be a number, got "${value}"`);
  }
  return parsed;
}

function optionalEnvBoolean(key: string, fallback: boolean): boolean {
  const value = process.env[key];
  if (!value) {
    return fallback;
  }
  return value === "true" || value === "1";
}

export const NODE_ENV = optionalEnv("NODE_ENV", "development");
export const IS_PRODUCTION = NODE_ENV === "production";

export const PORT = requireEnvNumber("PORT");
export const CLIENT_URL = requireEnv("CLIENT_URL");
export const DATABASE_FILE_NAME = requireEnv("DATABASE_FILE_NAME");

export const SALT_ROUNDS = requireEnvNumber("SALT_ROUNDS");
if (SALT_ROUNDS < 10) {
  throw new Error(`SALT_ROUNDS must be at least 10, got ${SALT_ROUNDS}`);
}

export const JWT_SECRET = requireEnv("JWT_SECRET");
if (Buffer.byteLength(JWT_SECRET, "utf8") < 32) {
  throw new Error("JWT_SECRET must be at least 32 bytes");
}

export const JWT_ISSUER = optionalEnv("JWT_ISSUER", "trackmylife-api");
export const JWT_AUDIENCE = optionalEnv("JWT_AUDIENCE", "trackmylife-web");

export const ACCESS_TOKEN_TTL_SECONDS = optionalEnvNumber(
  "ACCESS_TOKEN_TTL_SECONDS",
  15 * 60,
);

export const SESSION_IDLE_TTL_SECONDS = optionalEnvNumber(
  "SESSION_IDLE_TTL_SECONDS",
  14 * 24 * 60 * 60,
);

export const SESSION_ABSOLUTE_TTL_SECONDS = optionalEnvNumber(
  "SESSION_ABSOLUTE_TTL_SECONDS",
  30 * 24 * 60 * 60,
);

export const REFRESH_REUSE_LEEWAY_SECONDS = optionalEnvNumber(
  "REFRESH_REUSE_LEEWAY_SECONDS",
  10,
);

export const MAX_ACTIVE_SESSIONS_PER_USER = optionalEnvNumber(
  "MAX_ACTIVE_SESSIONS_PER_USER",
  10,
);

export const TRUST_PROXY = optionalEnvBoolean("TRUST_PROXY", false);

export const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN || undefined;
