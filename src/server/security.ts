import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export const ADMIN_STAFF_ROLES = [
  'super_admin',
  'admin',
  'finance_admin',
  'content_moderator',
  'support_agent',
];

export const USER_COOKIE_NAME = 'fb_user_session';
export const ADMIN_COOKIE_NAME = 'fb_admin_session';

let cachedSessionSecret: string | null = null;
let cachedWebhookSecret: string | null = null;

function getOrCreateRuntimeKey(key: string): string {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS internal_runtime_keys (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
    const existing = db.prepare(`SELECT value FROM internal_runtime_keys WHERE key = ?`).get(key) as
      | { value: string }
      | undefined;
    if (existing?.value) return existing.value;
    const generated = crypto.randomBytes(32).toString('hex');
    db.prepare(`INSERT OR IGNORE INTO internal_runtime_keys (key, value) VALUES (?, ?)`).run(key, generated);
    const saved = db.prepare(`SELECT value FROM internal_runtime_keys WHERE key = ?`).get(key) as
      | { value: string }
      | undefined;
    return saved?.value || generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (!cachedSessionSecret) {
    cachedSessionSecret = getOrCreateRuntimeKey('session_secret');
  }
  return cachedSessionSecret;
}

export function getWebhookSecret(): string {
  if (process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 12) {
    return process.env.PAYMENT_WEBHOOK_SECRET;
  }
  if (!cachedWebhookSecret) {
    cachedWebhookSecret = getOrCreateRuntimeKey('webhook_secret');
  }
  return cachedWebhookSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface SessionPayload {
  uid: string;
  role: string;
  scope: 'user' | 'admin';
  exp: number;
}

export function signSessionToken(uid: string, role: string, scope: 'user' | 'admin' = 'user'): string {
  const payload: SessionPayload = {
    uid,
    role,
    scope,
    exp: Date.now() + 1000 * 60 * 60 * 24, // 24h
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string, expectedScope?: 'user' | 'admin'): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    const tokenScope = parsed.scope || 'user';
    if (expectedScope && tokenScope !== expectedScope) return null;
    return { ...parsed, scope: tokenScope };
  } catch {
    return null;
  }
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || xfProto === 'https';
}

export function setSessionCookie(res: Response, req: Request, scope: 'user' | 'admin', token: string) {
  const name = scope === 'admin' ? ADMIN_COOKIE_NAME : USER_COOKIE_NAME;
  const https = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24}`,
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  const existing = res.getHeader('Set-Cookie');
  const cookieStr = parts.join('; ');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

export function clearSessionCookie(res: Response, req: Request, scope: 'user' | 'admin') {
  const name = scope === 'admin' ? ADMIN_COOKIE_NAME : USER_COOKIE_NAME;
  const https = isHttpsRequest(req);
  const parts = [`${name}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  const existing = res.getHeader('Set-Cookie');
  const cookieStr = parts.join('; ');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieStr);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

function verifyCookieCsrf(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;
  if (req.headers['x-requested-with'] === 'FreebookSPA') return true;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = String(req.headers.origin || '');
  if (origin && expectedHost) {
    try {
      if (new URL(origin).host === expectedHost) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function signWebhookPayload(rawBody: string): string {
  return crypto.createHmac('sha256', getWebhookSecret()).update(rawBody).digest('hex');
}

export function verifyWebhookSignature(rawBody: string, signatureHex: string): boolean {
  if (!signatureHex) return false;
  const expected = signWebhookPayload(rawBody);
  const a = Buffer.from(signatureHex, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface AuthedUser {
  id: string;
  email: string;
  username: string;
  full_name: string;
  role: string;
  account_status: string;
  is_verified: number;
  country: string;
  language: string;
  star_balance: number;
}

export interface AuthedRequest extends Request {
  currentUser?: AuthedUser;
  sessionScope?: 'user' | 'admin';
}

function extractScopedSession(req: Request, scope: 'user' | 'admin'): { token: string; viaCookie: boolean } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookieToken = parseCookie(req.headers.cookie, scope === 'admin' ? ADMIN_COOKIE_NAME : USER_COOKIE_NAME);
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return null;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const extracted = extractScopedSession(req, 'user');
  if (!extracted) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (extracted.viaCookie && !verifyCookieCsrf(req)) {
    return res.status(403).json({ error: 'Invalid request origin' });
  }
  const payload = verifySessionToken(extracted.token, 'user');
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
  const user = db.prepare(`
    SELECT id, email, username, full_name, role, account_status, is_verified, country, language, star_balance
    FROM users WHERE id = ?
  `).get(payload.uid) as AuthedUser | undefined;

  if (!user) {
    return res.status(401).json({ error: 'Account not found' });
  }
  if (user.account_status === 'banned' || user.account_status === 'suspended') {
    return res.status(403).json({ error: `Account is currently ${user.account_status}` });
  }
  req.currentUser = user;
  req.sessionScope = 'user';
  next();
}

export function requireAdminAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const extracted = extractScopedSession(req, 'admin');
  if (!extracted) {
    return res.status(401).json({ error: 'Administrator authentication required' });
  }
  if (extracted.viaCookie && !verifyCookieCsrf(req)) {
    return res.status(403).json({ error: 'Invalid request origin' });
  }
  const payload = verifySessionToken(extracted.token, 'admin');
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired admin session' });
  }
  const user = db.prepare(`
    SELECT id, email, username, full_name, role, account_status, is_verified, country, language, star_balance
    FROM users WHERE id = ?
  `).get(payload.uid) as AuthedUser | undefined;

  if (!user) {
    return res.status(401).json({ error: 'Administrator account not found' });
  }
  if (user.account_status !== 'active') {
    return res.status(403).json({ error: `Administrator account is ${user.account_status}` });
  }
  if (!ADMIN_STAFF_ROLES.includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: administrator privileges required' });
  }
  req.currentUser = user;
  req.sessionScope = 'admin';
  next();
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const extracted = extractScopedSession(req, 'user');
  if (extracted) {
    const payload = verifySessionToken(extracted.token, 'user');
    if (payload) {
      const user = db.prepare(`
        SELECT id, email, username, full_name, role, account_status, is_verified, country, language, star_balance
        FROM users WHERE id = ?
      `).get(payload.uid) as AuthedUser | undefined;
      if (user && user.account_status === 'active') {
        req.currentUser = user;
        req.sessionScope = 'user';
      }
    }
  }
  next();
}

export function requireRoles(...allowedRoles: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.currentUser) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.currentUser.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions for this action' });
    }
    next();
  };
}

// Sliding window rate limiter
const rateBuckets = new Map<string, number[]>();

export function rateLimit(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const key = `${bucketName}:${req.currentUser?.id || req.ip || 'anon'}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}

export function sanitizeSafeUrl(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('/src/assets/')) return trimmed;
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function recordAuditLog(
  actorUserId: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown>
) {
  db.prepare(`
    INSERT INTO admin_audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), actorUserId, actorRole, action, targetType, targetId, JSON.stringify(details));
}
