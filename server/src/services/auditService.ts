import type { Request } from 'express';
import { AuditLog } from '../db/models.js';

export interface AuditEventInput {
  action: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
  userOverride?: { id?: number | null; name: string; role: string };
}

function extractIp(req: Request): string | null {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 80);
  }
  return (req.ip || req.socket?.remoteAddress || null)?.slice(0, 80) ?? null;
}

/**
 * Non-blocking audit logger — never throws or breaks the main request,
 * and never logs passwords, tokens, or secrets.
 */
export function logAudit(req: Request, event: AuditEventInput): void {
  const actor = event.userOverride ?? req.user;
  if (!actor) return;

  void AuditLog.create({
    user_id: actor.id ?? null,
    user_name: String(actor.name || 'Unknown').slice(0, 150),
    user_role: String(actor.role || 'user').slice(0, 40),
    action: event.action.slice(0, 60),
    entity_type: event.entityType.slice(0, 60),
    entity_id:
      event.entityId !== undefined && event.entityId !== null
        ? String(event.entityId).slice(0, 80)
        : null,
    summary: event.summary.slice(0, 500),
    ip_address: extractIp(req),
  }).catch((err) => {
    console.warn('[audit] Failed to write audit log:', (err as Error).message);
  });
}
