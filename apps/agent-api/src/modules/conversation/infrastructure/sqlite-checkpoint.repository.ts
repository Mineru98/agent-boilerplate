import { Inject, Injectable } from '@nestjs/common';
import type { TenantId } from '@repo/shared-types';
import { AgentSqliteService } from '../../../shared/infrastructure/database/agent-sqlite.service';
import type {
  CheckpointRecord,
  CheckpointRepository,
  RunEventInput,
} from '../domain/checkpoint.repository.port';

@Injectable()
export class SqliteCheckpointRepository implements CheckpointRepository {
  constructor(@Inject(AgentSqliteService) private readonly sqlite: AgentSqliteService) {}

  appendEvent(input: RunEventInput): void {
    this.sqlite.db
      .prepare(
        `INSERT INTO run_events (run_id, thread_id, tenant_id, sub, event_kind, payload_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.runId,
        input.threadId,
        input.tenantId,
        input.sub,
        input.eventKind,
        JSON.stringify(input.payload),
        new Date().toISOString(),
      );
  }

  saveCheckpoint(
    tenantId: TenantId,
    threadId: string,
    runId: string,
    state: Record<string, unknown>,
  ): void {
    this.sqlite.db
      .prepare(
        `INSERT INTO agent_checkpoints (thread_id, tenant_id, run_id, state_json, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(thread_id, tenant_id)
         DO UPDATE SET run_id = excluded.run_id, state_json = excluded.state_json, updated_at = excluded.updated_at`,
      )
      .run(threadId, tenantId, runId, JSON.stringify(state), new Date().toISOString());
  }

  getCheckpoint(tenantId: TenantId, threadId: string): CheckpointRecord | null {
    const row = this.sqlite.db
      .prepare(
        `SELECT thread_id, tenant_id, run_id, state_json, updated_at
         FROM agent_checkpoints
         WHERE tenant_id = ? AND thread_id = ?`,
      )
      .get(tenantId, threadId) as unknown as CheckpointRecord | undefined;
    return row ? { ...row } : null;
  }
}
