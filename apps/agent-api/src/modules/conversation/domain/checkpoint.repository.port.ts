import type { TenantId } from '@repo/shared-types';

export interface RunEventInput {
  runId: string;
  threadId: string;
  tenantId: TenantId;
  sub: string;
  eventKind: string;
  payload: unknown;
}

export interface CheckpointRecord {
  thread_id: string;
  tenant_id: TenantId;
  run_id: string;
  state_json: string;
  updated_at: string;
}

export interface CheckpointRepository {
  appendEvent(input: RunEventInput): void;
  saveCheckpoint(
    tenantId: TenantId,
    threadId: string,
    runId: string,
    state: Record<string, unknown>,
  ): void;
  getCheckpoint(tenantId: TenantId, threadId: string): CheckpointRecord | null;
}

export const CHECKPOINT_REPOSITORY = Symbol('CHECKPOINT_REPOSITORY');
