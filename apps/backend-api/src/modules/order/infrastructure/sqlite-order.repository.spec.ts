import { afterEach, describe, expect, it } from 'vitest';
import { SqliteService } from '../../../shared/infrastructure/database/sqlite.service';
import { SqliteItemRepository } from '../../inventory/infrastructure/sqlite-item.repository';
import { SqliteOrderRepository } from './sqlite-order.repository';

describe('SqliteOrderRepository atomic stock transitions', () => {
  const services: SqliteService[] = [];

  function createRepos() {
    const sqlite = new SqliteService(':memory:');
    services.push(sqlite);
    return {
      items: new SqliteItemRepository(sqlite),
      orders: new SqliteOrderRepository(sqlite),
    };
  }

  afterEach(() => {
    while (services.length > 0) {
      services.pop()?.onModuleDestroy();
    }
  });

  it('decrements stock atomically on createOrder within the same tenant', () => {
    const { items, orders } = createRepos();
    const before = items.findItemById('tenant-a', 'ITEM-A1');
    const order = orders.createOrder('tenant-a', 'staff-a', { item_id: 'ITEM-A1', qty: 3 });
    const after = items.findItemById('tenant-a', 'ITEM-A1');

    expect(order.tenant_id).toBe('tenant-a');
    expect(after?.stock).toBe((before?.stock ?? 0) - 3);
  });

  it('restores stock when cancelling an order', () => {
    const { items, orders } = createRepos();
    const initial = items.findItemById('tenant-a', 'ITEM-A1');
    const order = orders.createOrder('tenant-a', 'staff-a', { item_id: 'ITEM-A1', qty: 4 });
    expect(items.findItemById('tenant-a', 'ITEM-A1')?.stock).toBe((initial?.stock ?? 0) - 4);

    const cancelled = orders.updateOrderStatus('tenant-a', order.id, 'cancelled');
    expect(cancelled?.status).toBe('cancelled');
    expect(items.findItemById('tenant-a', 'ITEM-A1')?.stock).toBe(initial?.stock);
  });
});
