import crypto from 'crypto';

/**
 * GateX Telemetry & Request Tracing Engine
 * Tracks live API throughput, latency, blocked threats, and rate-limit events in memory.
 */
const MAX_RECENT_EVENTS = 40;

const metrics = {
  startedAt: Date.now(),
  totalRequests: 0,
  blockedRateLimit: 0,
  sanitizedThreats: 0,
  authRejections: 0,
  serverErrors: 0,
  totalLatencyMs: 0,
  recentEvents: [],
};

export function recordEvent(event) {
  metrics.recentEvents.unshift({
    id: event.requestId || `gx_${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...event,
  });
  if (metrics.recentEvents.length > MAX_RECENT_EVENTS) {
    metrics.recentEvents.length = MAX_RECENT_EVENTS;
  }
}

export function incrementThreatCount(requestId, path, reason) {
  metrics.sanitizedThreats += 1;
  recordEvent({
    requestId,
    type: 'THREAT_SANITIZED',
    path,
    detail: reason,
    severity: 'high',
  });
}

export function incrementRateLimitBlock(requestId, path, tier) {
  metrics.blockedRateLimit += 1;
  recordEvent({
    requestId,
    type: 'RATE_LIMIT_BLOCKED',
    path,
    detail: `Exceeded ${tier} tier limit`,
    severity: 'medium',
  });
}

export function gatexTelemetryMiddleware(req, res, next) {
  const start = process.hrtime.bigint();
  const requestId = `gx_${crypto.randomBytes(6).toString('hex')}`;
  req.gatexRequestId = requestId;
  res.setHeader('X-GateX-Request-Id', requestId);

  metrics.totalRequests += 1;

  res.on('finish', () => {
    const durationNs = process.hrtime.bigint() - start;
    const durationMs = Number(durationNs) / 1_000_000;
    metrics.totalLatencyMs += durationMs;

    if (res.statusCode === 401 || res.statusCode === 403) {
      metrics.authRejections += 1;
    } else if (res.statusCode >= 500) {
      metrics.serverErrors += 1;
    }
  });

  next();
}

export function getGatexStats() {
  const avgLatencyMs =
    metrics.totalRequests > 0
      ? Number((metrics.totalLatencyMs / metrics.totalRequests).toFixed(2))
      : 0;

  return {
    gateway: 'GateX Zero-Trust API Gateway',
    version: '1.0.0',
    status: 'ACTIVE',
    uptimeSeconds: Math.floor((Date.now() - metrics.startedAt) / 1000),
    totalRequests: metrics.totalRequests,
    blockedRateLimit: metrics.blockedRateLimit,
    sanitizedThreats: metrics.sanitizedThreats,
    authRejections: metrics.authRejections,
    serverErrors: metrics.serverErrors,
    avgLatencyMs,
    recentEvents: metrics.recentEvents.slice(0, 15),
  };
}
