import { Inject, Injectable } from '@nestjs/common';
import type { A2uiSurfaceState, ChatMessageDto, ChatThreadDto, TenantId } from '@repo/shared-types';
import { randomUUID } from 'node:crypto';
import { AgentSqliteService } from '../../../shared/infrastructure/database/agent-sqlite.service';
import { makeMessagePreview, makeThreadTitle } from '../domain/thread-title.vo';
import type { AppendMessageInput, ThreadRepository } from '../domain/thread.repository.port';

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
  ui_surfaces_json: string | null;
  created_at: string;
}

function parseSurfacesJson(raw: string | null): A2uiSurfaceState[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as A2uiSurfaceState[]) : undefined;
  } catch {
    return undefined;
  }
}

@Injectable()
export class SqliteThreadRepository implements ThreadRepository {
  constructor(@Inject(AgentSqliteService) private readonly sqlite: AgentSqliteService) {}

  listThreads(tenantId: TenantId, sub: string): ChatThreadDto[] {
    const rows = this.sqlite.db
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
    const resolvedTitle = title.trim() || '새 채팅';

    this.sqlite.db
      .prepare(
        `INSERT INTO chat_threads (id, tenant_id, sub, title, last_message, message_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, '', 0, ?, ?)`,
      )
      .run(id, tenantId, sub, resolvedTitle, now, now);

    return {
      id,
      tenant_id: tenantId,
      sub,
      title: resolvedTitle,
      last_message: '',
      message_count: 0,
      created_at: now,
      updated_at: now,
    };
  }

  ensureThread(tenantId: TenantId, sub: string, threadId: string, titleHint: string): ChatThreadDto {
    const existing = this.sqlite.db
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
    this.sqlite.db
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
    const res = this.sqlite.db
      .prepare(
        `UPDATE chat_threads
         SET title = ?, updated_at = ?
         WHERE id = ? AND tenant_id = ? AND sub = ?`,
      )
      .run(trimmed, now, threadId, tenantId, sub);
    if (Number(res.changes) === 0) return null;

    const row = this.sqlite.db
      .prepare(
        `SELECT id, tenant_id, sub, title, last_message, message_count, created_at, updated_at
         FROM chat_threads
         WHERE id = ? AND tenant_id = ? AND sub = ?`,
      )
      .get(threadId, tenantId, sub) as unknown as RawThreadRow | undefined;
    return row ? { ...row } : null;
  }

  deleteThread(tenantId: TenantId, sub: string, threadId: string): boolean {
    this.sqlite.db
      .prepare('DELETE FROM chat_messages WHERE thread_id = ? AND tenant_id = ? AND sub = ?')
      .run(threadId, tenantId, sub);
    this.sqlite.db
      .prepare('DELETE FROM agent_checkpoints WHERE thread_id = ? AND tenant_id = ?')
      .run(threadId, tenantId);
    const res = this.sqlite.db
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
    const rows = this.sqlite.db
      .prepare(
        `SELECT id, thread_id, role, content, tool_name, tool_ok, blocked, ui_surfaces_json, created_at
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
      a2ui_surfaces: parseSurfacesJson(row.ui_surfaces_json),
      created_at: row.created_at,
    }));
  }

  appendMessage(tenantId: TenantId, sub: string, input: AppendMessageInput): ChatMessageDto {
    const thread = this.ensureThread(tenantId, sub, input.threadId, input.content);
    const id = `msg-${randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();

    const surfacesJson =
      input.a2uiSurfaces && input.a2uiSurfaces.length > 0
        ? JSON.stringify(input.a2uiSurfaces)
        : null;

    this.sqlite.db
      .prepare(
        `INSERT INTO chat_messages (id, thread_id, tenant_id, sub, role, content, tool_name, tool_ok, blocked, ui_surfaces_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        surfacesJson,
        now,
      );

    const nextTitle =
      input.role === 'user' && (thread.title === '새 채팅' || thread.message_count === 0)
        ? makeThreadTitle(input.content)
        : thread.title;
    const preview = makeMessagePreview(input.content);

    this.sqlite.db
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
      a2ui_surfaces: input.a2uiSurfaces,
      created_at: now,
    };
  }
}
