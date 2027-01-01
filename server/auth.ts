import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb, type StoredUser } from './db.ts';
import type { UserRecord, UserRole } from '../shared/types.ts';

// Use env signing secret when configured, or ephemeral cryptographic random bytes in memory.
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  exp: number;
}

export interface AuthedRequest extends Request {
  user?: StoredUser;
}

export function hashPassword(password: string): { passwordSalt: string; passwordHash: string } {
  const passwordSalt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.scryptSync(password, passwordSalt, 64).toString('hex');
  return { passwordSalt, passwordHash };
}

export function verifyPassword(password: string, passwordSalt: string, passwordHash: string): boolean {
  const derived = crypto.scryptSync(password, passwordSalt, 64);
  const stored = Buffer.from(passwordHash, 'hex');
  if (derived.length !== stored.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, stored);
}

export function hashPin(pin: string): { pinSalt: string; pinHash: string } {
  const pinSalt = crypto.randomBytes(16).toString('hex');
  const pinHash = crypto.scryptSync(pin, pinSalt, 32).toString('hex');
  return { pinSalt, pinHash };
}

export function verifyPin(pin: string, pinSalt: string, pinHash: string): boolean {
  const derived = crypto.scryptSync(pin, pinSalt, 32);
  const stored = Buffer.from(pinHash, 'hex');
  if (derived.length !== stored.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, stored);
}

export function generateOtpCode(): { code: string; codeHash: string; expiresAt: string } {
  const num = crypto.randomInt(100000, 1000000);
  const code = String(num);
  const codeHash = crypto.createHash('sha256').update(code, 'utf8').digest('hex');
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes
  return { code, codeHash, expiresAt };
}

export function hashOtpCode(code: string): string {
  return crypto.createHash('sha256').update(String(code || '').trim(), 'utf8').digest('hex');
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signToken(user: StoredUser): string {
  const payload: AuthTokenPayload = {
    userId: user.id,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!safeCompareStrings(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!payload.userId || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: StoredUser): UserRecord {
  const {
    passwordHash: _ph,
    passwordSalt: _ps,
    pinHash,
    pinSalt: _pins,
    failedLoginAttempts: _fl,
    lockedUntil: _lu,
    ...clean
  } = user;
  return {
    ...clean,
    hasPin: Boolean(pinHash),
  };
}

// Simple in-memory rate limiter for auth & recovery routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    existing.count += 1;
    if (existing.count > maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes and try again.',
      });
      return;
    }
    next();
  };
}

export function isAdminEnvConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function needsAdminSetup(): boolean {
  if (isAdminEnvConfigured()) return false;
  const db = getDb();
  return !db.adminClaimed && !db.users.some((u) => u.role === 'admin');
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      const db = getDb();
      const user = db.users.find((u) => u.id === payload.userId);
      if (user && !user.suspended) {
        req.user = user;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }
  if (user.suspended) {
    res.status(403).json({ error: 'This account has been suspended by the administrator.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    requireAuth(req, res, () => {
      if (!req.user || !roles.includes(req.user.role)) {
        res.status(403).json({ error: 'You do not have permission to perform this action.' });
        return;
      }
      next();
    });
  };
}
