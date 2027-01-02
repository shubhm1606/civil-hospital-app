import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { Op } from 'sequelize';
import {
  ALL_PERMISSION_KEYS,
  APP_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  parsePermissionsJson,
  staffCreateSchema,
  staffUpdateSchema,
  type AppPermission,
  type StaffDTO,
} from '@hospital/shared';

const PERMISSION_LABELS: Record<AppPermission, string> = Object.fromEntries(
  APP_PERMISSIONS.map((p) => [p.key, p.label])
) as Record<AppPermission, string>;

function formatPermissionList(perms: AppPermission[]): string {
  return perms.map((p) => PERMISSION_LABELS[p] ?? p).join(', ');
}
import { User } from '../db/models.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { isSmtpConfiguredAsync, sendStaffCredentialsEmail } from '../services/mailService.js';
import { realtimeHub } from '../services/realtimeService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

router.use(requireAuth, requireAdmin);

function toStaffDTO(user: User): StaffDTO {
  const role = user.role === 'admin' ? 'admin' : 'user';
  return {
    id: Number(user.id),
    name: user.name,
    email: user.email,
    role,
    permissions: parsePermissionsJson(user.permissions, role),
    createdAt: user.created_at ? new Date(user.created_at).toISOString() : null,
    updatedAt: user.updated_at ? new Date(user.updated_at).toISOString() : null,
  };
}

function serializePermissions(
  role: 'admin' | 'user',
  permissions: string[] | undefined
): string {
  if (role === 'admin') {
    return JSON.stringify(ALL_PERMISSION_KEYS);
  }
  const list = Array.isArray(permissions) ? permissions : DEFAULT_STAFF_PERMISSIONS;
  const validSet = new Set<string>(ALL_PERMISSION_KEYS);
  const clean = list.filter((p): p is AppPermission => validSet.has(p));
  return JSON.stringify(clean);
}

function generateTempPassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

// Check SMTP readiness (never exposes credentials)
router.get(
  '/mail-status',
  asyncHandler(async (_req, res) => {
    res.json({ status: true, configured: await isSmtpConfiguredAsync() });
  })
);

// List all staff accounts (password hash is never returned)
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [users, smtpConfigured] = await Promise.all([
      User.findAll({
        attributes: ['id', 'name', 'email', 'role', 'permissions', 'created_at', 'updated_at'],
        order: [['id', 'DESC']],
      }),
      isSmtpConfiguredAsync(),
    ]);
    res.json({
      status: true,
      smtpConfigured,
      data: users.map(toStaffDTO),
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid staff ID.');
    }
    const user = await User.findByPk(id, {
      attributes: ['id', 'name', 'email', 'role', 'permissions', 'created_at', 'updated_at'],
    });
    if (!user) {
      throw new HttpError(404, 'Staff account not found.');
    }
    res.json({ status: true, data: toStaffDTO(user) });
  })
);

// Create a new staff account and send credentials email
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = staffCreateSchema.parse(req.body);

    const existing = await User.findOne({ where: { email: parsed.email } });
    if (existing) {
      throw new HttpError(409, 'A staff account with this email already exists.');
    }

    const plainPassword =
      parsed.password && parsed.password.trim().length > 0
        ? parsed.password.trim()
        : generateTempPassword(10);

    const passwordHash = await bcrypt.hash(plainPassword, 10);

    const created = await User.create({
      name: parsed.name,
      email: parsed.email,
      password: passwordHash,
      role: parsed.role,
      permissions: serializePermissions(parsed.role, parsed.permissions),
    });

    let emailSent = false;
    let emailMessage: string | undefined;

    if (parsed.sendEmail) {
      const mailResult = await sendStaffCredentialsEmail({
        to: parsed.email,
        name: parsed.name,
        email: parsed.email,
        password: plainPassword,
        role: parsed.role,
      });
      emailSent = mailResult.sent;
      emailMessage = mailResult.sent
        ? `Login credentials emailed to ${parsed.email}.`
        : mailResult.reason;
    }

    const dto = toStaffDTO(created);
    realtimeHub.broadcast('staff:changed', { action: 'created', id: dto.id });
    const permSummary =
      dto.role === 'admin'
        ? 'all (Admin)'
        : `${dto.permissions.length}/${ALL_PERMISSION_KEYS.length}: ${
            dto.permissions.length ? formatPermissionList(dto.permissions) : 'None'
          }`;
    logAudit(req, {
      action: 'STAFF_CREATE',
      entityType: 'staff',
      entityId: dto.id,
      summary: `Created staff account ${dto.name} (${dto.email}, role: ${dto.role}, permissions: ${permSummary})`,
    });

    res.status(201).json({
      status: true,
      message: emailSent
        ? `Staff added successfully! Credentials sent to ${parsed.email}.`
        : 'Staff added successfully!',
      emailSent,
      emailMessage,
      // Returned once on creation so admin can share manually if SMTP is not configured
      temporaryPassword: emailSent ? undefined : plainPassword,
      data: dto,
    });
  })
);

// Update existing staff account (optional password reset & resend email)
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid staff ID.');
    }
    const parsed = staffUpdateSchema.parse(req.body);

    const staff = await User.findByPk(id);
    if (!staff) {
      throw new HttpError(404, 'Staff account not found.');
    }

    if (req.user?.id === id && parsed.role !== 'admin') {
      throw new HttpError(400, 'You cannot remove administrator access from your own account.');
    }

    const duplicateEmail = await User.findOne({
      where: { email: parsed.email, id: { [Op.ne]: id } },
    });
    if (duplicateEmail) {
      throw new HttpError(409, 'Another staff account already uses this email address.');
    }

    const prevName = staff.name;
    const prevEmail = staff.email;
    const prevRole: 'admin' | 'user' = staff.role === 'admin' ? 'admin' : 'user';
    const prevPermissions = parsePermissionsJson(staff.permissions, prevRole);

    const updates: {
      name: string;
      email: string;
      role: 'admin' | 'user';
      permissions?: string;
      password?: string;
    } = {
      name: parsed.name,
      email: parsed.email,
      role: parsed.role,
    };

    if (parsed.permissions !== undefined || parsed.role === 'admin') {
      updates.permissions = serializePermissions(parsed.role, parsed.permissions);
    }

    const newPlainPassword =
      parsed.password && parsed.password.trim().length > 0 ? parsed.password.trim() : '';

    if (newPlainPassword) {
      updates.password = await bcrypt.hash(newPlainPassword, 10);
    }

    await staff.update(updates);

    let emailSent = false;
    let emailMessage: string | undefined;

    if (parsed.sendEmail && newPlainPassword) {
      const mailResult = await sendStaffCredentialsEmail({
        to: parsed.email,
        name: parsed.name,
        email: parsed.email,
        password: newPlainPassword,
        role: parsed.role,
        isPasswordReset: true,
      });
      emailSent = mailResult.sent;
      emailMessage = mailResult.sent
        ? `Updated credentials emailed to ${parsed.email}.`
        : mailResult.reason;
    }

    const dto = toStaffDTO(staff);
    const addedPerms = dto.permissions.filter((p) => !prevPermissions.includes(p));
    const removedPerms = prevPermissions.filter((p) => !dto.permissions.includes(p));

    const profileChanges: string[] = [];
    if (prevName !== dto.name) profileChanges.push(`name: ${prevName} → ${dto.name}`);
    if (prevEmail !== dto.email) profileChanges.push(`email: ${prevEmail} → ${dto.email}`);
    if (prevRole !== dto.role) profileChanges.push(`role: ${prevRole} → ${dto.role}`);
    if (newPlainPassword) profileChanges.push('password reset');

    realtimeHub.broadcast('staff:changed', { action: 'updated', id: dto.id });

    if (profileChanges.length > 0) {
      logAudit(req, {
        action: 'STAFF_UPDATE',
        entityType: 'staff',
        entityId: dto.id,
        summary: `Updated staff ${dto.name} (${dto.email}) — ${profileChanges.join(', ')}`,
      });
    }

    if (addedPerms.length > 0 || removedPerms.length > 0) {
      const parts: string[] = [];
      if (addedPerms.length > 0) parts.push(`Added: [${formatPermissionList(addedPerms)}]`);
      if (removedPerms.length > 0) parts.push(`Removed: [${formatPermissionList(removedPerms)}]`);
      logAudit(req, {
        action: 'STAFF_PERMISSIONS_UPDATE',
        entityType: 'staff',
        entityId: dto.id,
        summary: `Permissions changed for ${dto.name} (${dto.email}) — ${parts.join('; ')}`,
      });
    }

    if (profileChanges.length === 0 && addedPerms.length === 0 && removedPerms.length === 0) {
      logAudit(req, {
        action: 'STAFF_UPDATE',
        entityType: 'staff',
        entityId: dto.id,
        summary: `Saved staff account ${dto.name} (${dto.email}, role: ${dto.role}, no field changes)`,
      });
    }

    res.json({
      status: true,
      message: emailSent
        ? `Staff updated and new credentials sent to ${parsed.email}.`
        : 'Staff updated successfully!',
      emailSent,
      emailMessage,
      temporaryPassword: newPlainPassword && !emailSent && parsed.sendEmail ? newPlainPassword : undefined,
      data: dto,
    });
  })
);

// Delete staff account (cannot delete self)
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid staff ID.');
    }
    if (req.user?.id === id) {
      throw new HttpError(400, 'You cannot delete your own currently signed-in account.');
    }
    const staff = await User.findByPk(id);
    if (!staff) {
      throw new HttpError(404, 'Staff account not found.');
    }
    await staff.destroy();
    realtimeHub.broadcast('staff:changed', { action: 'deleted', id });
    logAudit(req, {
      action: 'STAFF_DELETE',
      entityType: 'staff',
      entityId: id,
      summary: `Deleted staff account #${id}`,
    });
    res.json({ status: true, message: 'Staff account removed successfully!' });
  })
);

export default router;
