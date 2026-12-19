import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { AgentStreamEvent } from '@repo/shared-types';
import { EventEmitter } from 'node:events';
import Redis from 'ioredis';

export type EventListener = (event: AgentStreamEvent) => void;

export interface PubSubAdapter {
  readonly mode: 'redis' | 'in-memory';
  publish(channel: string, event: AgentStreamEvent): Promise<void>;
  subscribe(channel: string, listener: EventListener): Promise<() => Promise<void>>;
}

export const PUBSUB_ADAPTER = Symbol('PUBSUB_ADAPTER');

export class InMemoryPubSubAdapter implements PubSubAdapter {
  readonly mode = 'in-memory' as const;
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  async publish(channel: string, event: AgentStreamEvent): Promise<void> {
    this.emitter.emit(channel, event);
  }

  async subscribe(channel: string, listener: EventListener): Promise<() => Promise<void>> {
    this.emitter.on(channel, listener);
    return async () => {
      this.emitter.off(channel, listener);
    };
  }
}

@Injectable()
export class RedisPubSubAdapter implements PubSubAdapter, OnModuleDestroy {
  private readonly fallback = new InMemoryPubSubAdapter();
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private redisReady = false;
  private readonly localListeners = new Map<string, Set<EventListener>>();

  constructor() {
    if (process.env.REDIS_ENABLED === 'false') {
      return;
    }
    const redisUrl = process.env.REDIS_URL?.trim();
    if (!redisUrl) {
      return;
    }
    void this.tryConnect(redisUrl);
  }

  get mode(): 'redis' | 'in-memory' {
    return this.redisReady ? 'redis' : 'in-memory';
  }

  private async tryConnect(redisUrl: string): Promise<void> {
    try {
      const pub = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null,
      });
      const sub = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null,
      });

      pub.on('error', () => {
        this.redisReady = false;
      });
      sub.on('error', () => {
        this.redisReady = false;
      });

      await Promise.all([pub.connect(), sub.connect()]);
      sub.on('message', (channel, raw) => {
        const listeners = this.localListeners.get(channel);
        if (!listeners) return;
        try {
          const event = JSON.parse(raw) as AgentStreamEvent;
          for (const listener of listeners) {
            listener(event);
          }
        } catch {
          // Ignore invalid payloads
        }
      });

      this.pubClient = pub;
      this.subClient = sub;
      this.redisReady = true;
      console.log('[agent-api] Redis pub/sub connected');
    } catch {
      this.redisReady = false;
      console.log('[agent-api] Redis unavailable; falling back to InMemoryPubSubAdapter');
    }
  }

  async publish(channel: string, event: AgentStreamEvent): Promise<void> {
    if (this.redisReady && this.pubClient) {
      try {
        await this.pubClient.publish(channel, JSON.stringify(event));
        return;
      } catch {
        this.redisReady = false;
      }
    }
    await this.fallback.publish(channel, event);
  }

  async subscribe(channel: string, listener: EventListener): Promise<() => Promise<void>> {
    if (this.redisReady && this.subClient) {
      let listeners = this.localListeners.get(channel);
      if (!listeners) {
        listeners = new Set();
        this.localListeners.set(channel, listeners);
        await this.subClient.subscribe(channel);
      }
      listeners.add(listener);

      return async () => {
        const current = this.localListeners.get(channel);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) {
          this.localListeners.delete(channel);
          await this.subClient?.unsubscribe(channel).catch(() => undefined);
        }
      };
    }

    return this.fallback.subscribe(channel, listener);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.pubClient?.quit(), this.subClient?.quit()]);
  }
}
