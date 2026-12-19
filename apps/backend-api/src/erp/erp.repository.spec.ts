import { describe, expect, it, afterEach } from 'vitest';
import { SqliteService } from '../db/sqlite.service';
import { SqliteErpRepository } from './erp.repository';

describe('SqliteErpRepository tenant isolation', () => {
  const services: SqliteService[] = [];

  function createRepo() {
    const sqlite = new SqliteService(':memory:');
    services.push(sqlite);
    return new SqliteErpRepository(sqlite);
  }

  afterEach(() => {
    while (services.length > 0) {
      services.pop()?.onModuleDestroy();
    }
  });

  it('scopes listItems and findItemById strictly to tenant_id', () => {
    const repo = createRepo();
    const tenantAItems = repo.listItems('tenant-a');
    expect(tenantAItems.length).toBeGreaterThan(0);
    expect(tenantAItems.every((i) => i.tenant_id === 'tenant-a')).toBe(true);
    expect(repo.findItemById('tenant-a', 'ITEM-B1')).toBeNull();
  });

  it('blocks cross-tenant updates and deletes', () => {
    const repo = createRepo();
    expect(repo.updateItem('tenant-a', 'ITEM-B1', { stock: 999 })).toBeNull();
    expect(repo.deleteItem('tenant-a', 'ITEM-B1')).toBe(false);

    const untouched = repo.findItemById('tenant-b', 'ITEM-B1');
    expect(untouched?.stock).toBe(18);
  });

  it('decrements stock atomically on createOrder within the same tenant', () => {
    const repo = createRepo();
    const before = repo.findItemById('tenant-a', 'ITEM-A1');
    const order = repo.createOrder('tenant-a', 'staff-a', { item_id: 'ITEM-A1', qty: 3 });
    const after = repo.findItemById('tenant-a', 'ITEM-A1');

    expect(order.tenant_id).toBe('tenant-a');
    expect(after?.stock).toBe((before?.stock ?? 0) - 3);
  });

  it('restores stock when cancelling an order and supports delta stock updates', () => {
    const repo = createRepo();
    const initial = repo.findItemById('tenant-a', 'ITEM-A1');
    const order = repo.createOrder('tenant-a', 'staff-a', { item_id: 'ITEM-A1', qty: 4 });
    expect(repo.findItemById('tenant-a', 'ITEM-A1')?.stock).toBe((initial?.stock ?? 0) - 4);

    const cancelled = repo.updateOrderStatus('tenant-a', order.id, 'cancelled');
    expect(cancelled?.status).toBe('cancelled');
    expect(repo.findItemById('tenant-a', 'ITEM-A1')?.stock).toBe(initial?.stock);

    const restocked = repo.updateItem('tenant-a', 'ITEM-A3', { delta: 12 });
    expect(restocked?.stock).toBe(20);
  });
});
