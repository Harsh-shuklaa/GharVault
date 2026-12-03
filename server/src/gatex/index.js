import express from 'express';
import { gatexTelemetryMiddleware, getGatexStats } from './telemetry.js';
import { gatexSecurityGuard } from './securityGuard.js';
import { gatexRateLimiter } from './rateLimiter.js';

/**
 * GateX — Zero-Trust API Gateway & Traffic Guard Middleware
 */
export function gatexMiddleware() {
  return [gatexTelemetryMiddleware, gatexSecurityGuard, gatexRateLimiter];
}

export const gatexRouter = express.Router();

// GET /api/gatex/stats — Returns live GateX security & traffic telemetry
gatexRouter.get('/stats', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required to view GateX telemetry.' });
  }
  return res.json(getGatexStats());
});

export { getGatexStats };
