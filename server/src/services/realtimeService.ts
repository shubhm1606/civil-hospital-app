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
  connectedAt: string;
}

class RealtimeHub {
  private clients = new Map<string, SseClient>();
  private counter = 0;

  getOnlineStaff(): OnlineStaffMember[] {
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

  getConnectionCount(): number {
    return this.clients.size;
  }

  register(req: Request, res: Response, user: AuthUser): void {
    const id = `${Date.now()}-${++this.counter}`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const client: SseClient = {
      id,
      user,
      res,
      connectedAt: new Date().toISOString(),
    };
    this.clients.set(id, client);

    // Send initial connection ack
    this.writeEvent(res, 'connected', {
      clientId: id,
      onlineCount: this.clients.size,
      staff: this.getOnlineStaff(),
    });

    // Heartbeat every 25s to keep LAN proxies/browsers alive
    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        this.remove(id, heartbeat);
      }
    }, 25000);

    // Notify everyone about updated online presence
    this.broadcast('presence:updated', {
      onlineCount: this.clients.size,
      staff: this.getOnlineStaff(),
    });

    req.on('close', () => {
      this.remove(id, heartbeat);
    });
  }

  private remove(id: string, heartbeat: NodeJS.Timeout): void {
    clearInterval(heartbeat);
    if (this.clients.delete(id)) {
      this.broadcast('presence:updated', {
        onlineCount: this.clients.size,
        staff: this.getOnlineStaff(),
      });
    }
  }

  private writeEvent(res: Response, event: RealtimeEventType, payload: unknown): void {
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
        this.clients.delete(id);
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
