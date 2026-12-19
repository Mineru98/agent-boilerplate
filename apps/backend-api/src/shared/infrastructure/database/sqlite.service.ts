import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SQLITE_DB_PATH = Symbol('SQLITE_DB_PATH');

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
export class SqliteService implements OnModuleDestroy {
  readonly db: DatabaseSync;
  readonly dbPath: string;

  constructor(@Optional() @Inject(SQLITE_DB_PATH) customPath?: string) {
    const rawPath =
      customPath ??
      process.env.SQLITE_PATH ??
      process.env.ERP_SQLITE_PATH ??
      './data/erp.sqlite';
    this.dbPath = resolveSqlitePath(rawPath);
    if (this.dbPath !== ':memory:') {
      mkdirSync(dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);
    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.ensureSchemaAndSeed();
  }

  private ensureSchemaAndSeed(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        name TEXT NOT NULL,
        stock INTEGER NOT NULL CHECK (stock >= 0),
        price INTEGER NOT NULL CHECK (price >= 0),
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_items_tenant ON items(tenant_id);

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        qty INTEGER NOT NULL CHECK (qty > 0),
        status TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id);
    `);

    const row = this.db.prepare('SELECT COUNT(*) AS count FROM items').get() as { count: number };
    if (row.count > 0) {
      return;
    }

    const now = new Date().toISOString();
    const insertItem = this.db.prepare(`
      INSERT OR IGNORE INTO items (id, tenant_id, name, stock, price, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const seedItems = [
      ['ITEM-A1', 'tenant-a', '토스 포스 단말기 Mini', 24, 189000],
      ['ITEM-A2', 'tenant-a', '열전사 영수증 롤 (50입)', 120, 32000],
      ['ITEM-A3', 'tenant-a', '무선 바코드 스캐너 Pro', 8, 79000],
      ['ITEM-B1', 'tenant-b', '스마트 물류 라벨 프린터', 18, 245000],
      ['ITEM-B2', 'tenant-b', 'RFID 재고 스캔 패드', 9, 410000],
    ] as const;

    for (const [id, tenantId, name, stock, price] of seedItems) {
      insertItem.run(id, tenantId, name, stock, price, now);
    }

    const insertOrder = this.db.prepare(`
      INSERT OR IGNORE INTO orders (id, tenant_id, item_id, qty, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertOrder.run('ORD-A101', 'tenant-a', 'ITEM-A1', 2, 'confirmed', 'staff-a', now);
    insertOrder.run('ORD-B201', 'tenant-b', 'ITEM-B1', 1, 'confirmed', 'staff-b', now);
  }

  onModuleDestroy(): void {
    this.db.close();
  }
}
