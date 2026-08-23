import ApiError from "../utils/api-error";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
};

/**
 * Swap for a Redis-backed implementation before running more than one API
 * instance — an in-process counter lets an attacker multiply their budget by
 * the number of replicas behind the load balancer.
 */
export interface RateLimitStore {
  hit(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  peek(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  reset(key: string): Promise<void>;
}

type Bucket = { count: number; resetAt: number };

export class MemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, Bucket>();

  constructor(sweepIntervalMs = 60_000) {
    setInterval(() => this.sweep(), sweepIntervalMs).unref?.();
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

  private result(count: number, limit: number, resetAt: number): RateLimitResult {
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      limit,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)),
    };
  }

  async hit(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;

    return this.result(bucket.count, limit, bucket.resetAt);
  }

  async peek(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    const expired = !bucket || bucket.resetAt <= now;

    return this.result(
      expired ? 0 : bucket.count,
      limit,
      expired ? now + windowMs : bucket.resetAt,
    );
  }

  async reset(key: string): Promise<void> {
    this.buckets.delete(key);
  }
}

export const rateLimitStore: RateLimitStore = new MemoryRateLimitStore();

export function tooManyRequests(result: RateLimitResult): ApiError {
  return new ApiError(
    429,
    "Too many requests. Please try again later.",
    [],
    {
      "Retry-After": String(result.retryAfterSeconds),
      "RateLimit-Limit": String(result.limit),
      "RateLimit-Remaining": "0",
      "RateLimit-Reset": String(result.retryAfterSeconds),
    },
  );
}
