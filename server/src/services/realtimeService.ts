import type { Request, Response } from 'express';
import type { AuthUser } from '@hospital/shared';

export type RealtimeEventType =
  | 'connected'
  | 'presence:updated'
  | 'emergency:changed'
  | 'pricing:changed'
  | 'opd:created'
  | 'opd:updated'
  | 'ipd:created'
  | 'doctor:changed'
  | 'staff:changed';

export interface OnlineStaffMember {
  userId: number;
  name: string;
  role: 'admin' | 'user';
  connections: number;
}

interface SseClient {
  id: string;
  user: AuthUser;
  res: Response;
  heartbeat: NodeJS.Timeout;
  connectedAt: number;
}

const MAX_CONNECTIONS_PER_USER = 3;
const STALE_CONNECTION_TTL_MS = 2 * 60 * 1000; // 2 min max lifetime before clean proxy reconnect

class RealtimeHub {
  private clients = new Map<string, SseClient>();
  private counter = 0;

  private pruneDeadClients(): boolean {
    let removed = false;
    const now = Date.now();
    for (const [id, client] of this.clients.entries()) {
      if (
        client.res.destroyed ||
        client.res.writableEnded ||
        now - client.connectedAt > STALE_CONNECTION_TTL_MS
      ) {
        clearInterval(client.heartbeat);
        this.clients.delete(id);
        try {
          if (!client.res.writableEnded) client.res.end();
        } catch {
          // ignore
        }
        removed = true;
      }
    }
    return removed;
  }

  getOnlineStaff(): OnlineStaffMember[] {
    this.pruneDeadClients();
    const grouped = new Map<number, OnlineStaffMember>();
    for (const client of this.clients.values()) {
      const existing = grouped.get(client.user.id);
      if (existing) {
        existing.connections += 1;
      } else {
        grouped.set(client.user.id, {
          userId: client.user.id,
          name: client.user.name,
          role: client.user.role,
          connections: 1,
        });
      }
    }
    return Array.from(grouped.values());
  }

  /**
   * Returns the number of unique online staff users (never inflated by multiple tabs or ghost sockets).
   */
  getOnlineUserCount(): number {
    return this.getOnlineStaff().length;
  }

  getConnectionCount(): number {
    this.pruneDeadClients();
    return this.clients.size;
  }

  register(req: Request, res: Response, user: AuthUser): void {
    this.pruneDeadClients();

    // Evict oldest connections for this user if proxy reconnects pile up
    const userClients = Array.from(this.clients.values())
      .filter((c) => c.user.id === user.id)
      .sort((a, b) => a.connectedAt - b.connectedAt);

    while (userClients.length >= MAX_CONNECTIONS_PER_USER) {
      const oldest = userClients.shift();
      if (!oldest) break;
      clearInterval(oldest.heartbeat);
      this.clients.delete(oldest.id);
      try {
        if (!oldest.res.writableEnded) oldest.res.end();
      } catch {
        // ignore
      }
    }

    const id = `${Date.now()}-${++this.counter}`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    // Heartbeat every 25s; also evicts dead/stale proxy sockets
    const heartbeat = setInterval(() => {
      if (res.destroyed || res.writableEnded || Date.now() - client.connectedAt > STALE_CONNECTION_TTL_MS) {
        this.remove(id);
        return;
      }
      try {
        res.write(': heartbeat\n\n');
      } catch {
        this.remove(id);
      }
    }, 25000);

    const client: SseClient = {
      id,
      user,
      res,
      heartbeat,
      connectedAt: Date.now(),
    };
    this.clients.set(id, client);

    const staff = this.getOnlineStaff();
    const onlineCount = staff.length;

    // Send initial connection ack
    this.writeEvent(res, 'connected', {
      clientId: id,
      onlineCount,
      staff,
    });

    // Notify everyone about updated unique online staff presence
    this.broadcast('presence:updated', {
      onlineCount,
      staff,
    });

    const cleanup = () => this.remove(id);
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  }

  private remove(id: string): void {
    const existing = this.clients.get(id);
    if (!existing) return;
    clearInterval(existing.heartbeat);
    this.clients.delete(id);
    try {
      if (!existing.res.writableEnded) existing.res.end();
    } catch {
      // ignore
    }
    const staff = this.getOnlineStaff();
    this.broadcast('presence:updated', {
      onlineCount: staff.length,
      staff,
    });
  }

  private writeEvent(res: Response, event: RealtimeEventType, payload: unknown): void {
    if (res.destroyed || res.writableEnded) {
      throw new Error('SSE stream closed');
    }
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  broadcast(event: RealtimeEventType, payload: Record<string, unknown> = {}): void {
    const enriched = {
      ...payload,
      timestamp: new Date().toISOString(),
    };
    for (const [id, client] of this.clients.entries()) {
      try {
        this.writeEvent(client.res, event, enriched);
      } catch {
        clearInterval(client.heartbeat);
        this.clients.delete(id);
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
