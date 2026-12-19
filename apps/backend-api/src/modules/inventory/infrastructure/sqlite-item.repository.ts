import { Inject, Injectable } from '@nestjs/common';
import type { CreateItemDto, ItemDto, TenantId, UpdateItemDto } from '@repo/shared-types';
import { SqliteService } from '../../../shared/infrastructure/database/sqlite.service';
import { applyItemUpdate, generateItemId, LOW_STOCK_THRESHOLD } from '../domain/item.entity';
import type { ItemQueryOptions, ItemRepository } from '../domain/item.repository.port';

interface RawItemRow {
  id: string;
  tenant_id: TenantId;
  name: string;
  stock: number;
  price: number;
  updated_at: string;
}

@Injectable()
export class SqliteItemRepository implements ItemRepository {
  constructor(@Inject(SqliteService) private readonly sqlite: SqliteService) {}

  listItems(tenantId: TenantId, opts?: ItemQueryOptions): ItemDto[] {
    const conditions = ['tenant_id = ?'];
    const params: Array<string | number> = [tenantId];

    if (opts?.query && opts.query.trim().length > 0) {
      const pattern = `%${opts.query.trim()}%`;
      conditions.push('(name LIKE ? OR id LIKE ?)');
      params.push(pattern, pattern);
    }

    if (opts?.lowStockOnly) {
      conditions.push(`stock <= ${LOW_STOCK_THRESHOLD}`);
    }

    const rows = this.sqlite.db
      .prepare(
        `SELECT id, tenant_id, name, stock, price, updated_at
         FROM items
         WHERE ${conditions.join(' AND ')}
         ORDER BY id ASC`,
      )
      .all(...params) as unknown as RawItemRow[];
    return rows.map((row) => ({ ...row }));
  }

  findItemById(tenantId: TenantId, id: string): ItemDto | null {
    const row = this.sqlite.db
      .prepare(
        `SELECT id, tenant_id, name, stock, price, updated_at
         FROM items
         WHERE tenant_id = ? AND id = ?`,
      )
      .get(tenantId, id) as unknown as RawItemRow | undefined;
    return row ? { ...row } : null;
  }

  createItem(tenantId: TenantId, dto: CreateItemDto): ItemDto {
    const id = generateItemId(tenantId, dto.id);
    const now = new Date().toISOString();

    this.sqlite.db
      .prepare(
        `INSERT INTO items (id, tenant_id, name, stock, price, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(id, tenantId, dto.name, dto.stock, dto.price, now);

    return {
      id,
      tenant_id: tenantId,
      name: dto.name,
      stock: dto.stock,
      price: dto.price,
      updated_at: now,
    };
  }

  updateItem(tenantId: TenantId, id: string, dto: UpdateItemDto): ItemDto | null {
    const existing = this.findItemById(tenantId, id);
    if (!existing) {
      return null;
    }

    const next = applyItemUpdate(existing, dto);
    const now = new Date().toISOString();

    const result = this.sqlite.db
      .prepare(
        `UPDATE items
         SET name = ?, stock = ?, price = ?, updated_at = ?
         WHERE tenant_id = ? AND id = ?`,
      )
      .run(next.name, next.stock, next.price, now, tenantId, id);

    if (result.changes === 0) {
      return null;
    }

    return {
      id,
      tenant_id: tenantId,
      name: next.name,
      stock: next.stock,
      price: next.price,
      updated_at: now,
    };
  }

  deleteItem(tenantId: TenantId, id: string): boolean {
    const result = this.sqlite.db
      .prepare('DELETE FROM items WHERE tenant_id = ? AND id = ?')
      .run(tenantId, id);
    return Number(result.changes) > 0;
  }
}
