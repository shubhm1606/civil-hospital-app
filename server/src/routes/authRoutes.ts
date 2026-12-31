import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { loginSchema, parsePermissionsJson, type AuthUser } from '@hospital/shared';
import { env } from '../config/env.js';
import { User } from '../db/models.js';
import {
  clearAuthCookies,
  ensureCsrfCookie,
  issueAuthCookie,
  requireAuth,
} from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.nodeEnv === 'test',
  message: { status: false, message: 'Too many login attempts. Please try again later.' },
});

function verifyPasswordCompatibleWithLaravel(plain: string, storedHash: string): Promise<boolean> {
  // Laravel produces $2y$ bcrypt hashes; bcryptjs expects $2a$/$2b$.
  const normalized = storedHash.startsWith('$2y$')
    ? `$2a$${storedHash.slice(4)}`
    : storedHash;
  return bcrypt.compare(plain, normalized);
}

router.get('/csrf', (req, res) => {
  const existing = req.cookies?.[env.csrfCookieName] as string | undefined;
  const token = ensureCsrfCookie(res, existing);
  res.json({ status: true, csrfToken: token });
});

router.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.parse(req.body);
    const user = await User.findOne({ where: { email: parsed.email } });

    if (!user) {
      res.status(401).json({
        status: false,
        message: 'The provided credentials do not match our records.',
      });
      return;
    }

    const ok = await verifyPasswordCompatibleWithLaravel(parsed.password, user.password);
    if (!ok) {
      res.status(401).json({
        status: false,
        message: 'The provided credentials do not match our records.',
      });
      return;
    }

    const role = user.role === 'admin' ? 'admin' : 'user';
    const authUser: AuthUser = {
      id: Number(user.id),
      name: user.name,
      email: user.email,
      role,
      permissions: parsePermissionsJson(user.permissions, role),
    };

    const csrfToken = issueAuthCookie(res, authUser, Boolean(parsed.remember));

    logAudit(req, {
      action: 'LOGIN',
      entityType: 'auth',
      entityId: authUser.id,
      summary: `${authUser.name} (${authUser.email}) signed in`,
      userOverride: { id: authUser.id, name: authUser.name, role: authUser.role },
    });

    res.json({
      status: true,
      message: 'Login successful',
      user: authUser,
      csrfToken,
      showEmergencyPrompt: true,
    });
  })
);

router.post('/logout', (req, res) => {
  clearAuthCookies(res);
  res.json({ status: true, message: 'Logged out successfully' });
});

router.get('/me', requireAuth, (req, res) => {
  const existing = req.cookies?.[env.csrfCookieName] as string | undefined;
  const csrfToken = ensureCsrfCookie(res, existing);
  res.json({ status: true, user: req.user, csrfToken });
});

export default router;
