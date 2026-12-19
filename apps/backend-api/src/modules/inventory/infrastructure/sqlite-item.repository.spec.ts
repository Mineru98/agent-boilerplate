import { afterEach, describe, expect, it } from 'vitest';
import { SqliteService } from '../../../shared/infrastructure/database/sqlite.service';
import { SqliteItemRepository } from './sqlite-item.repository';

describe('SqliteItemRepository tenant isolation', () => {
  const services: SqliteService[] = [];

  function createRepo() {
    const sqlite = new SqliteService(':memory:');
    services.push(sqlite);
    return new SqliteItemRepository(sqlite);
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

  it('supports delta stock updates', () => {
    const repo = createRepo();
    const restocked = repo.updateItem('tenant-a', 'ITEM-A3', { delta: 12 });
    expect(restocked?.stock).toBe(20);
  });
});
