import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const envPath = resolve(process.cwd(), '.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const sqlitePath = resolve(
  process.cwd(),
  process.env.SQLITE_PATH || process.env.ERP_SQLITE_PATH || './data/erp.sqlite',
);
const reset = process.argv.includes('--reset');

mkdirSync(dirname(sqlitePath), { recursive: true });

const db = new DatabaseSync(sqlitePath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

db.exec(`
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
`);

if (reset) {
  db.exec('DELETE FROM orders; DELETE FROM items; DELETE FROM run_events; DELETE FROM agent_checkpoints;');
}

const now = new Date().toISOString();

const seedItems = [
  { id: 'ITEM-A1', tenant_id: 'tenant-a', name: '토스 포스 단말기 Mini', stock: 24, price: 189000 },
  { id: 'ITEM-A2', tenant_id: 'tenant-a', name: '열전사 영수증 롤 (50입)', stock: 120, price: 32000 },
  { id: 'ITEM-A3', tenant_id: 'tenant-a', name: '무선 바코드 스캐너 Pro', stock: 8, price: 79000 },
  { id: 'ITEM-B1', tenant_id: 'tenant-b', name: '스마트 물류 라벨 프린터', stock: 18, price: 245000 },
  { id: 'ITEM-B2', tenant_id: 'tenant-b', name: 'RFID 재고 스캔 패드', stock: 9, price: 410000 },
];

const seedOrders = [
  { id: 'ORD-A101', tenant_id: 'tenant-a', item_id: 'ITEM-A1', qty: 2, status: 'confirmed', created_by: 'staff-a' },
  { id: 'ORD-B201', tenant_id: 'tenant-b', item_id: 'ITEM-B1', qty: 1, status: 'confirmed', created_by: 'staff-b' },
];

const insertItem = db.prepare(`
  INSERT OR IGNORE INTO items (id, tenant_id, name, stock, price, updated_at)
  VALUES (?, ?, ?, ?, ?, ?)
`);

for (const item of seedItems) {
  insertItem.run(item.id, item.tenant_id, item.name, item.stock, item.price, now);
}

const insertOrder = db.prepare(`
  INSERT OR IGNORE INTO orders (id, tenant_id, item_id, qty, status, created_by, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

for (const order of seedOrders) {
  insertOrder.run(
    order.id,
    order.tenant_id,
    order.item_id,
    order.qty,
    order.status,
    order.created_by,
    now,
  );
}

const itemCount = db.prepare('SELECT COUNT(*) AS count FROM items').get();
const orderCount = db.prepare('SELECT COUNT(*) AS count FROM orders').get();
db.close();

console.log(`[seed] SQLite WAL ready at ${sqlitePath} (items=${itemCount.count}, orders=${orderCount.count})`);
