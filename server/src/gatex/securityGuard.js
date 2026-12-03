import { incrementThreatCount } from './telemetry.js';

/**
 * GateX Security Guard
 * 1. Enforces Zero-Trust HTTP Security Headers
 * 2. Recursively strips NoSQL injection operators ($gt, $ne, $where) & Prototype Pollution keys (__proto__, constructor)
 */

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeObject(obj, threatsFound = []) {
  if (!obj || typeof obj !== 'object') return obj;

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      obj[i] = sanitizeObject(obj[i], threatsFound);
    }
    return obj;
  }

  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key) || key.startsWith('$')) {
      threatsFound.push(key);
      delete obj[key];
      continue;
    }
    if (obj[key] && typeof obj[key] === 'object') {
      obj[key] = sanitizeObject(obj[key], threatsFound);
    }
  }
  return obj;
}

export function gatexSecurityGuard(req, res, next) {
  // 1. Apply strict security headers
  res.removeHeader('X-Powered-By');
  res.setHeader('X-GateX-Protected', 'true');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(self), camera=(self)');

  // 2. Sanitize body, query, and params against NoSQL injection & prototype pollution
  const threats = [];
  if (req.body && typeof req.body === 'object') {
    sanitizeObject(req.body, threats);
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObject(req.query, threats);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObject(req.params, threats);
  }

  if (threats.length > 0) {
    incrementThreatCount(
      req.gatexRequestId,
      req.originalUrl || req.url,
      `Stripped suspicious keys: ${threats.slice(0, 3).join(', ')}`
    );
  }

  next();
}
