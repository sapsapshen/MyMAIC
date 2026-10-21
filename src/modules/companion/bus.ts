import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import type { CompanionEvent, LearningState } from '@/lib/companion/types';

export interface CompanionBusMessage {
  learnerId: string;
  state?: LearningState;
  event?: CompanionEvent;
}

export interface CompanionBusTransport {
  publish(payload: string): Promise<void>;
  subscribe(handler: (payload: string) => void): () => void;
}

export interface CompanionBus {
  publish(message: CompanionBusMessage): void;
  subscribe(learnerId: string, handler: (message: CompanionBusMessage) => void): () => void;
  subscriberCount(learnerId: string): number;
  readonly originId: string;
}

interface WireEnvelope {
  origin: string;
  message: CompanionBusMessage;
}

export const COMPANION_BUS_CHANNEL = 'mymaic_companion_bus';
const MAX_NOTIFY_BYTES = 7_800;
const RECONNECT_MIN_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
const PROCESS_ORIGIN = `${process.pid}-${randomUUID()}`;

function channel(learnerId: string): string {
  return `companion:${learnerId}`;
}

export function createCompanionBus(transport?: CompanionBusTransport, originId = PROCESS_ORIGIN): CompanionBus {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(0);
  let remoteUnsubscribe: (() => void) | null = null;

  const ensureRemoteSubscription = () => {
    if (!transport || remoteUnsubscribe) return;
    remoteUnsubscribe = transport.subscribe((payload) => {
      let envelope: WireEnvelope;
      try {
        envelope = JSON.parse(payload) as WireEnvelope;
      } catch {
        return;
      }
      if (!envelope?.message?.learnerId || envelope.origin === originId) {
        return;
      }
      emitter.emit(channel(envelope.message.learnerId), envelope.message);
    });
  };

  return {
    originId,
    publish(message) {
      emitter.emit(channel(message.learnerId), message);
      if (!transport) return;

      const envelope: WireEnvelope = { origin: originId, message };
      let serialized = JSON.stringify(envelope);
      if (Buffer.byteLength(serialized, 'utf8') > MAX_NOTIFY_BYTES && message.state) {
        serialized = JSON.stringify({ origin: originId, message: { learnerId: message.learnerId, event: message.event } });
      }
      if (Buffer.byteLength(serialized, 'utf8') > MAX_NOTIFY_BYTES) {
        console.warn('[companion-bus] message too large to broadcast across instances', {
          learnerId: message.learnerId,
          bytes: Buffer.byteLength(serialized, 'utf8'),
        });
        return;
      }

      void transport.publish(serialized).catch((error) => {
        console.warn('[companion-bus] cross-instance publish failed', {
          message: error instanceof Error ? error.message : String(error),
        });
      });
    },
    subscribe(learnerId, handler) {
      ensureRemoteSubscription();
      emitter.on(channel(learnerId), handler);
      return () => emitter.off(channel(learnerId), handler);
    },
    subscriberCount(learnerId) {
      return emitter.listenerCount(channel(learnerId));
    },
  };
}

export class InMemoryBusTransport implements CompanionBusTransport {
  private handlers = new Set<(payload: string) => void>();

  async publish(payload: string) {
    for (const handler of this.handlers) {
      handler(payload);
    }
  }

  subscribe(handler: (payload: string) => void) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }
}

export class PostgresBusTransport implements CompanionBusTransport {
  private handlers = new Set<(payload: string) => void>();
  private client: Client | null = null;
  private connecting: Promise<void> | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempt = 0;
  private stopped = false;

  private async connect() {
    if (this.stopped || this.client) return;
    const { Client } = await import('pg');
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error('DATABASE_URL is not configured for the companion bus.');
    }

    const client = new Client({ connectionString });
    client.on('notification', (notification) => {
      if (notification.channel !== COMPANION_BUS_CHANNEL || !notification.payload) return;
      for (const handler of this.handlers) {
        handler(notification.payload);
      }
    });
    client.on('error', (error) => {
      console.warn('[companion-bus] listener connection error', { message: error.message });
      this.handleDisconnect();
    });
    client.on('end', () => this.handleDisconnect());

    await client.connect();
    await client.query(`LISTEN ${COMPANION_BUS_CHANNEL}`);
    this.client = client;
    this.reconnectAttempt = 0;
  }

  private handleDisconnect() {
    if (this.client) {
      const client = this.client;
      this.client = null;
      void client.end().catch(() => undefined);
    }
    if (this.stopped || !this.handlers.size) return;

    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_MIN_MS * 2 ** this.reconnectAttempt);
    this.reconnectAttempt += 1;
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensureConnected();
    }, delay);
    this.reconnectTimer.unref?.();
  }

  private async ensureConnected() {
    if (this.client || this.connecting || this.stopped) return;
    this.connecting = this.connect()
      .catch((error) => {
        console.warn('[companion-bus] listener connection failed', {
          message: error instanceof Error ? error.message : String(error),
        });
        this.handleDisconnect();
      })
      .finally(() => {
        this.connecting = null;
      });
    await this.connecting;
  }

  async publish(payload: string) {
    const { query } = await import('@/modules/kernel');
    await query('SELECT pg_notify($1, $2)', [COMPANION_BUS_CHANNEL, payload]);
  }

  subscribe(handler: (payload: string) => void) {
    this.handlers.add(handler);
    void this.ensureConnected();
    return () => {
      this.handlers.delete(handler);
      if (!this.handlers.size) {
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        const client = this.client;
        this.client = null;
        void client?.end().catch(() => undefined);
      }
    };
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __mymaicCompanionBusV2: CompanionBus | undefined;
}

function hasDatabase() {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function getBus(): CompanionBus {
  if (!globalThis.__mymaicCompanionBusV2) {
    globalThis.__mymaicCompanionBusV2 = createCompanionBus(
      hasDatabase() ? new PostgresBusTransport() : undefined,
    );
  }
  return globalThis.__mymaicCompanionBusV2;
}

export function publish(message: CompanionBusMessage): void {
  getBus().publish(message);
}

export function subscribe(
  learnerId: string,
  handler: (message: CompanionBusMessage) => void,
): () => void {
  return getBus().subscribe(learnerId, handler);
}

export function subscriberCount(learnerId: string): number {
  return getBus().subscriberCount(learnerId);
}
