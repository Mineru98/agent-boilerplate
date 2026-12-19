import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const AGENT_SQLITE_DB_PATH = Symbol('AGENT_SQLITE_DB_PATH');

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

@Injectable()
export class AgentSqliteService implements OnModuleDestroy {
  readonly db: DatabaseSync;

  constructor(@Optional() @Inject(AGENT_SQLITE_DB_PATH) customPath?: string) {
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
        ui_surfaces_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_chat_messages_thread ON chat_messages(tenant_id, sub, thread_id, created_at ASC);
    `);

    const columns = this.db
      .prepare('PRAGMA table_info(chat_messages)')
      .all() as Array<{ name: string }>;
    if (!columns.some((col) => col.name === 'ui_surfaces_json')) {
      this.db.exec('ALTER TABLE chat_messages ADD COLUMN ui_surfaces_json TEXT;');
    }
  }

  onModuleDestroy(): void {
    this.db.close();
  }
}
