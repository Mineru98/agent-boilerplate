import type { AgentStreamEvent } from '@repo/shared-types';
import { EventEmitter } from 'node:events';
import type { EventListener, PubSubPort } from '../domain/pubsub.port';

export class InMemoryPubSubAdapter implements PubSubPort {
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
