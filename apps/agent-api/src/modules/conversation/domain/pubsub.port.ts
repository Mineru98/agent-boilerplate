import type { AgentStreamEvent } from '@repo/shared-types';

export type EventListener = (event: AgentStreamEvent) => void;

export interface PubSubPort {
  readonly mode: 'redis' | 'in-memory';
  publish(channel: string, event: AgentStreamEvent): Promise<void>;
  subscribe(channel: string, listener: EventListener): Promise<() => Promise<void>>;
}

export const PUBSUB_PORT = Symbol('PUBSUB_PORT');
