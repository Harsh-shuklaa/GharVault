import { incrementRateLimitBlock } from './telemetry.js';

/**
 * GateX Sliding-Window Rate Limiter
 * Protects Auth, Doxie AI, and general API routes from brute-force, quota exhaustion, and DoS floods.
 */

const stores = {
  auth: new Map(),
  ai: new Map(),
  standard: new Map(),
};

const TIER_CONFIG = {
  auth: { windowMs: 15 * 60 * 1000, max: 40, label: 'Auth Brute-Force Guard' },
  ai: { windowMs: 10 * 60 * 1000, max: 45, label: 'Doxie AI Quota Guard' },
  standard: { windowMs: 60 * 1000, max: 240, label: 'Standard API Shield' },
};

// Periodic stale bucket cleanup every 5 minutes to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [tier, map] of Object.entries(stores)) {
    const windowMs = TIER_CONFIG[tier].windowMs;
    for (const [key, timestamps] of map.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) map.delete(key);
      else map.set(key, fresh);
    }
  }
}, 5 * 60 * 1000).unref();

function resolveTier(path) {
  if (path.startsWith('/api/auth')) return 'auth';
  if (path.startsWith('/api/documents/ask-ai') || path.startsWith('/api/documents/scan')) return 'ai';
  return 'standard';
}

function getClientKey(req, tier) {
  const userId = req.user?._id?.toString() || req.user?.id?.toString();
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) || req.ip || 'unknown';
  return userId ? `${tier}:u:${userId}` : `${tier}:ip:${ip}`;
}

export function gatexRateLimiter(req, res, next) {
  const urlPath = req.originalUrl || req.url || '';
  if (!urlPath.startsWith('/api') || urlPath === '/api/health') {
    return next();
  }

  const tier = resolveTier(urlPath);
  const config = TIER_CONFIG[tier];
  const store = stores[tier];
  const key = getClientKey(req, tier);
  const now = Date.now();

  const existing = store.get(key) || [];
  const validTimestamps = existing.filter((ts) => now - ts < config.windowMs);

  const remaining = Math.max(0, config.max - validTimestamps.length);
  res.setHeader('X-GateX-Tier', tier);
  res.setHeader('X-RateLimit-Limit', String(config.max));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, remaining - 1)));

  if (validTimestamps.length >= config.max) {
    const oldest = validTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((config.windowMs - (now - oldest)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    incrementRateLimitBlock(req.gatexRequestId, urlPath, tier);

    return res.status(429).json({
      error: `GateX Rate Limit: Too many requests on ${tier} tier. Please wait ${retryAfterSec}s.`,
      gateway: 'GateX',
      tier,
      retryAfterSeconds: retryAfterSec,
    });
  }

  validTimestamps.push(now);
  store.set(key, validTimestamps);
  return next();
}
