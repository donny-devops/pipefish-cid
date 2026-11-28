/**
 * Security middleware: response headers + lightweight API rate limiting.
 * No external deps — the limiter is a fixed-window in-memory counter, which
 * is the right tradeoff for a single-node deployment (a multi-replica deploy
 * would swap this for Redis without touching call sites).
 */
import type { Context, Next } from "hono";

/** Security headers applied to every response. */
export async function securityHeaders(c: Context, next: Next) {
  await next();
  const h = c.res.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // CSP: self + Google Fonts (loaded in index.html); inline styles are required
  // by React inline style props (chart bars), so style-src keeps 'unsafe-inline'.
  if (!c.req.path.startsWith("/api/")) {
    h.set(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data:",
        "connect-src 'self'",
        "manifest-src 'self'",
        "worker-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; "),
    );
  }
}

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  windowMs: number;
  max: number;
}

/**
 * Fixed-window rate limiter keyed by client IP. Exceeding clients get a JSON
 * 429 with Retry-After. The bucket map is pruned lazily on each request.
 */
export function rateLimiter({ windowMs, max }: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();
  return async (c: Context, next: Next) => {
    const now = Date.now();
    const ip =
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
      c.req.header("x-real-ip") ??
      "unknown";
    let b = buckets.get(ip);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + windowMs };
      buckets.set(ip, b);
    }
    b.count++;
    // lazy prune so the map can't grow unboundedly under IP churn
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
    }
    if (b.count > max) {
      const retryAfter = Math.ceil((b.resetAt - now) / 1000);
      c.header("Retry-After", String(retryAfter));
      return c.json({ error: "Too Many Requests" }, 429);
    }
    await next();
  };
}
