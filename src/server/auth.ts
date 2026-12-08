import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';
import type { UserRole } from '../shared/constants.ts';

const RUNTIME_SECRET = process.env.SAMS_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthUser {
  id: number;
  school_id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  personnel_id: number | null;
  is_active: number;
}

export interface AuthRequest extends Request {
  authUser?: AuthUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}

interface SessionPayload {
  uid: number;
  role: UserRole;
  exp: number;
}

interface SignedFilePayload {
  type: 'doc' | 'template';
  id: number;
  uid: number;
  exp: number;
}

function signPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', RUNTIME_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', RUNTIME_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T & { exp?: number };
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionToken(user: AuthUser): string {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
  };
  return signPayload(payload);
}

export function createSignedFileToken(type: 'doc' | 'template', id: number, uid: number): string {
  const payload: SignedFilePayload = {
    type,
    id,
    uid,
    exp: Date.now() + 5 * 60 * 1000, // 5 minutes short-lived Signed URL
  };
  return signPayload(payload);
}

export function verifySignedFileToken(token: string): SignedFilePayload | null {
  return verifySignedPayload<SignedFilePayload>(token);
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySignedPayload<SessionPayload>(token);
  if (!payload) {
    res.status(401).json({ error: 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่' });
    return;
  }

  const user = db
    .prepare(
      'SELECT id, school_id, username, email, full_name, role, personnel_id, is_active FROM users WHERE id = ?'
    )
    .get(payload.uid) as AuthUser | undefined;

  if (!user || !user.is_active) {
    res.status(403).json({ error: 'บัญชีผู้ใช้งานถูกระงับหรือไม่พบในระบบ' });
    return;
  }

  req.authUser = user;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'คุณไม่มีสิทธิ์เข้าถึงฟังก์ชันหรือข้อมูลในส่วนนี้' });
      return;
    }
    next();
  };
}
