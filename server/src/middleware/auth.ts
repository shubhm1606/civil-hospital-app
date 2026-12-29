import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  parsePermissionsJson,
  type AppPermission,
  type AuthUser,
  type UserRole,
} from '@hospital/shared';
import { env } from '../config/env.js';
import { User } from '../db/models.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: number;
  name: string;
  email: string;
  role: UserRole;
}

export function issueAuthCookie(res: Response, user: AuthUser, remember: boolean): string {
  const token = jwt.sign(
    {
      sub: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    } satisfies JwtPayload,
    env.jwtSecret,
    {
      expiresIn: (remember ? env.jwtRememberExpiresIn : env.jwtExpiresIn) as jwt.SignOptions['expiresIn'],
    }
  );

  const maxAgeMs = remember ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;

  res.cookie(env.cookieName, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge: maxAgeMs,
  });

  // Also ensure a readable CSRF token cookie exists for double-submit protection
  return ensureCsrfCookie(res);
}

export function ensureCsrfCookie(res: Response, existingToken?: string): string {
  const token = existingToken && existingToken.length >= 16
    ? existingToken
    : crypto.randomBytes(24).toString('hex');

  res.cookie(env.csrfCookieName, token, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });

  return token;
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  });
  res.clearCookie(env.csrfCookieName, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  });
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = req.cookies?.[env.cookieName] as string | undefined;
  if (!token) {
    res.status(401).json({ status: false, message: 'Authentication required' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as unknown as JwtPayload;
    const dbUser = await User.findByPk(Number(decoded.sub), {
      attributes: ['id', 'name', 'email', 'role', 'permissions'],
    });
    if (!dbUser) {
      res.status(401).json({ status: false, message: 'Account no longer exists. Please log in again.' });
      return;
    }
    const role: UserRole = dbUser.role === 'admin' ? 'admin' : 'user';
    req.user = {
      id: Number(dbUser.id),
      name: dbUser.name,
      email: dbUser.email,
      role,
      permissions: parsePermissionsJson(dbUser.permissions, role),
    };
    next();
  } catch {
    res.status(401).json({ status: false, message: 'Session expired or invalid. Please log in again.' });
  }
}

export function requirePermission(...allowed: AppPermission[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ status: false, message: 'Authentication required' });
      return;
    }
    if (req.user.role === 'admin') {
      next();
      return;
    }
    const hasAny = allowed.some((p) => req.user!.permissions.includes(p));
    if (!hasAny) {
      res.status(403).json({
        status: false,
        message: 'Access denied. Administrator has not granted permission for this section.',
      });
      return;
    }
    next();
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ status: false, message: 'Authentication required' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ status: false, message: 'Unauthorized access. Administrator role required.' });
    return;
  }
  next();
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF check for state-changing requests authenticated via cookies.
 */
export function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }
  // Skip CSRF only for login where cookie is not yet established
  if (req.path === '/api/auth/login') {
    next();
    return;
  }
  // If client sends auth cookie, verify matching X-CSRF-Token header
  if (req.cookies?.[env.cookieName]) {
    const cookieToken = req.cookies?.[env.csrfCookieName] as string | undefined;
    const headerToken = req.get('x-csrf-token');
    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      res.status(403).json({ status: false, message: 'Invalid or missing CSRF token.' });
      return;
    }
  }
  next();
}
