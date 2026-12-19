import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { ChatMessageDto, ChatThreadDto, TenantId } from '@repo/shared-types';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function findWorkspaceRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    if (existsSync(resolve(dir, 'pnpm-workspace.yaml'))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return startDir;
}

function resolveSqlitePath(rawPath: string): string {
  if (rawPath === ':memory:') return ':memory:';
  if (isAbsolute(rawPath)) return rawPath;
  return resolve(findWorkspaceRoot(process.cwd()), rawPath);
}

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

interface RawThreadRow {
  id: string;
  tenant_id: TenantId;
  sub: string;
  title: string;
  last_message: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

interface RawMessageRow {
  id: string;
  thread_id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_name: string | null;
  tool_ok: number | null;
  blocked: number | null;
  created_at: string;
}

@Injectable()
export class SqliteCheckpointRepo implements OnModuleDestroy {
  private readonly db: DatabaseSync;

  constructor(customPath?: string) {
    const rawPath =
      customPath ??
      process.env.SQLITE_PATH ??
      process.env.AGENT_SQLITE_PATH ??
      './data/erp.sqlite';
    const dbPath = resolveSqlitePath(rawPath);
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS run_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id TEXT NOT NULL,
        thread_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        sub TEXT NOT NULL,
        event_kind TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_run_events_tenant_run ON run_events(tenant_id, run_id);

      CREATE TABLE IF NOT EXISTS agent_checkpoints (
        thread_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        run_id TEXT NOT NULL,
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (thread_id, tenant_id)
      );

      CREATE TABLE IF NOT EXISTS chat_threads (
        id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        sub TEXT NOT NULL,
        title TEXT NOT NULL,
        last_message TEXT NOT NULL DEFAULT '',
        message_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (id, tenant_id, sub)
      );
      CREATE INDEX IF NOT EXISTS idx_chat_threads_owner ON chat_threads(tenant_id, sub, updated_at DESC);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        thread_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        sub TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        tool_name TEXT,
        tool_ok INTEGER,
        blocked INTEGER,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(tenant_id, sub, thread_id, created_at ASC);
    `);
  }

  appendEvent(input: RunEventInput): void {
    this.db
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
    this.db
      .prepare(
        `INSERT INTO agent_checkpoints (thread_id, tenant_id, run_id, state_json, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(thread_id, tenant_id)
         DO UPDATE SET run_id = excluded.run_id, state_json = excluded.state_json, updated_at = excluded.updated_at`,
      )
      .run(threadId, tenantId, runId, JSON.stringify(state), new Date().toISOString());
  }

  getCheckpoint(tenantId: TenantId, threadId: string): CheckpointRecord | null {
    const row = this.db
      .prepare(
        `SELECT thread_id, tenant_id, run_id, state_json, updated_at
         FROM agent_checkpoints
         WHERE tenant_id = ? AND thread_id = ?`,
      )
      .get(tenantId, threadId) as unknown as CheckpointRecord | undefined;
    return row ? { ...row } : null;
  }

  listThreads(tenantId: TenantId, sub: string): ChatThreadDto[] {
    const rows = this.db
      .prepare(
        `SELECT id, tenant_id, sub, title, last_message, message_count, created_at, updated_at
         FROM chat_threads
         WHERE tenant_id = ? AND sub = ?
         ORDER BY updated_at DESC`,
      )
      .all(tenantId, sub) as unknown as RawThreadRow[];
    return rows.map((row) => ({ ...row }));
  }

  createThread(tenantId: TenantId, sub: string, title = '새 채팅'): ChatThreadDto {
    const id = `thr-${randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO chat_threads (id, tenant_id, sub, title, last_message, message_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, '', 0, ?, ?)`,
      )
      .run(id, tenantId, sub, title.trim() || '새 채팅', now, now);

    return {
      id,
      tenant_id: tenantId,
      sub,
      title: title.trim() || '새 채팅',
      last_message: '',
      message_count: 0,
      created_at: now,
      updated_at: now,
    };
  }

  ensureThread(tenantId: TenantId, sub: string, threadId: string, titleHint: string): ChatThreadDto {
    const existing = this.db
      .prepare(
        `SELECT id, tenant_id, sub, title, last_message, message_count, created_at, updated_at
         FROM chat_threads
         WHERE id = ? AND tenant_id = ? AND sub = ?`,
      )
      .get(threadId, tenantId, sub) as unknown as RawThreadRow | undefined;

    if (existing) {
      return { ...existing };
    }

    const title = makeThreadTitle(titleHint);
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO chat_threads (id, tenant_id, sub, title, last_message, message_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, '', 0, ?, ?)`,
      )
      .run(threadId, tenantId, sub, title, now, now);

    return {
      id: threadId,
      tenant_id: tenantId,
      sub,
      title,
      last_message: '',
      message_count: 0,
      created_at: now,
      updated_at: now,
    };
  }

  renameThread(
    tenantId: TenantId,
    sub: string,
    threadId: string,
    title: string,
  ): ChatThreadDto | null {
    const trimmed = title.trim();
    if (!trimmed) return null;
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE chat_threads
         SET title = ?, updated_at = ?
         WHERE id = ? AND tenant_id = ? AND sub = ?`,
      )
      .run(trimmed, now, threadId, tenantId, sub);
    if (Number(res.changes) === 0) return null;

    const row = this.db
      .prepare(
        `SELECT id, tenant_id, sub, title, last_message, message_count, created_at, updated_at
         FROM chat_threads
         WHERE id = ? AND tenant_id = ? AND sub = ?`,
      )
      .get(threadId, tenantId, sub) as unknown as RawThreadRow | undefined;
    return row ? { ...row } : null;
  }

  deleteThread(tenantId: TenantId, sub: string, threadId: string): boolean {
    this.db
      .prepare('DELETE FROM chat_messages WHERE thread_id = ? AND tenant_id = ? AND sub = ?')
      .run(threadId, tenantId, sub);
    this.db
      .prepare('DELETE FROM agent_checkpoints WHERE thread_id = ? AND tenant_id = ?')
      .run(threadId, tenantId);
    const res = this.db
      .prepare('DELETE FROM chat_threads WHERE id = ? AND tenant_id = ? AND sub = ?')
      .run(threadId, tenantId, sub);
    return Number(res.changes) > 0;
  }

  listMessages(
    tenantId: TenantId,
    sub: string,
    threadId: string,
    limit = 50,
  ): ChatMessageDto[] {
    const rows = this.db
      .prepare(
        `SELECT id, thread_id, role, content, tool_name, tool_ok, blocked, created_at
         FROM chat_messages
         WHERE tenant_id = ? AND sub = ? AND thread_id = ?
         ORDER BY created_at ASC, rowid ASC
         LIMIT ?`,
      )
      .all(tenantId, sub, threadId, limit) as unknown as RawMessageRow[];

    return rows.map((row) => ({
      id: row.id,
      thread_id: row.thread_id,
      role: row.role,
      content: row.content,
      tool_name: row.tool_name ?? undefined,
      tool_ok: row.tool_ok === null ? undefined : row.tool_ok === 1,
      blocked: row.blocked === null ? undefined : row.blocked === 1,
      created_at: row.created_at,
    }));
  }

  appendMessage(
    tenantId: TenantId,
    sub: string,
    input: {
      threadId: string;
      role: 'user' | 'assistant';
      content: string;
      toolName?: string;
      toolOk?: boolean;
      blocked?: boolean;
    },
  ): ChatMessageDto {
    const thread = this.ensureThread(tenantId, sub, input.threadId, input.content);
    const id = `msg-${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO chat_messages (id, thread_id, tenant_id, sub, role, content, tool_name, tool_ok, blocked, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.threadId,
        tenantId,
        sub,
        input.role,
        input.content,
        input.toolName ?? null,
        input.toolOk === undefined ? null : input.toolOk ? 1 : 0,
        input.blocked === undefined ? null : input.blocked ? 1 : 0,
        now,
      );

    const nextTitle =
      input.role === 'user' && (thread.title === '새 채팅' || thread.message_count === 0)
        ? makeThreadTitle(input.content)
        : thread.title;
    const preview = input.content.replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);

    this.db
      .prepare(
        `UPDATE chat_threads
         SET title = ?, last_message = ?, message_count = message_count + 1, updated_at = ?
         WHERE id = ? AND tenant_id = ? AND sub = ?`,
      )
      .run(nextTitle, preview, now, input.threadId, tenantId, sub);

    return {
      id,
      thread_id: input.threadId,
      role: input.role,
      content: input.content,
      tool_name: input.toolName,
      tool_ok: input.toolOk,
      blocked: input.blocked,
      created_at: now,
    };
  }

  onModuleDestroy(): void {
    this.db.close();
  }
}

function makeThreadTitle(text: string): string {
  const cleaned = text.replace(/^\/\w+\s*/, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '새 채팅';
  return cleaned.length > 26 ? `${cleaned.slice(0, 26)}…` : cleaned;
}
