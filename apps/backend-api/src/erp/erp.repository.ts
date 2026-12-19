import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateItemDto,
  CreateOrderDto,
  ItemDto,
  OrderDto,
  TenantId,
  UpdateItemDto,
} from '@repo/shared-types';
import { randomUUID } from 'node:crypto';
import { SqliteService } from '../db/sqlite.service';

export interface ErpRepository {
  listItems(tenantId: TenantId, opts?: { query?: string; lowStockOnly?: boolean }): ItemDto[];
  findItemById(tenantId: TenantId, id: string): ItemDto | null;
  createItem(tenantId: TenantId, dto: CreateItemDto): ItemDto;
  updateItem(tenantId: TenantId, id: string, dto: UpdateItemDto): ItemDto | null;
  deleteItem(tenantId: TenantId, id: string): boolean;
  listOrders(tenantId: TenantId, status?: OrderDto['status']): OrderDto[];
  createOrder(tenantId: TenantId, createdBy: string, dto: CreateOrderDto): OrderDto;
  updateOrderStatus(
    tenantId: TenantId,
    id: string,
    status: OrderDto['status'],
  ): OrderDto | null;
  deleteOrder(tenantId: TenantId, id: string): boolean;
}

export const ERP_REPOSITORY = Symbol('ERP_REPOSITORY');

interface RawItemRow {
  id: string;
  tenant_id: TenantId;
  name: string;
  stock: number;
  price: number;
  updated_at: string;
}

interface RawOrderRow {
  id: string;
  tenant_id: TenantId;
  item_id: string;
  item_name: string | null;
  qty: number;
  status: OrderDto['status'];
  created_by: string;
  created_at: string;
}

@Injectable()
export class SqliteErpRepository implements ErpRepository {
  constructor(@Inject(SqliteService) private readonly sqlite: SqliteService) {}

  listItems(tenantId: TenantId, opts?: { query?: string; lowStockOnly?: boolean }): ItemDto[] {
    const conditions = ['tenant_id = ?'];
    const params: Array<string | number> = [tenantId];

    if (opts?.query && opts.query.trim().length > 0) {
      const pattern = `%${opts.query.trim()}%`;
      conditions.push('(name LIKE ? OR id LIKE ?)');
      params.push(pattern, pattern);
    }

    if (opts?.lowStockOnly) {
      conditions.push('stock <= 10');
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
    const prefix = tenantId === 'tenant-a' ? 'ITEM-A' : 'ITEM-B';
    const id = dto.id?.trim() || `${prefix}${randomUUID().slice(0, 6).toUpperCase()}`;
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

    const nextName = dto.name ?? existing.name;
    const nextStock =
      dto.stock !== undefined
        ? dto.stock
        : dto.delta !== undefined
          ? existing.stock + dto.delta
          : existing.stock;
    if (nextStock < 0) {
      throw new BadRequestException({
        code: 'INVALID_STOCK',
        message: `재고는 0 미만이 될 수 없습니다. 현재 재고는 ${existing.stock}개입니다.`,
      });
    }
    const nextPrice = dto.price ?? existing.price;
    const now = new Date().toISOString();

    const result = this.sqlite.db
      .prepare(
        `UPDATE items
         SET name = ?, stock = ?, price = ?, updated_at = ?
         WHERE tenant_id = ? AND id = ?`,
      )
      .run(nextName, nextStock, nextPrice, now, tenantId, id);

    if (result.changes === 0) {
      return null;
    }

    return {
      id,
      tenant_id: tenantId,
      name: nextName,
      stock: nextStock,
      price: nextPrice,
      updated_at: now,
    };
  }

  deleteItem(tenantId: TenantId, id: string): boolean {
    const result = this.sqlite.db
      .prepare('DELETE FROM items WHERE tenant_id = ? AND id = ?')
      .run(tenantId, id);
    return Number(result.changes) > 0;
  }

  listOrders(tenantId: TenantId, status?: OrderDto['status']): OrderDto[] {
    const conditions = ['o.tenant_id = ?'];
    const params: string[] = [tenantId];
    if (status) {
      conditions.push('o.status = ?');
      params.push(status);
    }

    const rows = this.sqlite.db
      .prepare(
        `SELECT o.id, o.tenant_id, o.item_id, i.name AS item_name, o.qty, o.status, o.created_by, o.created_at
         FROM orders o
         LEFT JOIN items i ON i.id = o.item_id AND i.tenant_id = o.tenant_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY o.created_at DESC, o.id DESC`,
      )
      .all(...params) as unknown as RawOrderRow[];

    return rows.map((row) => ({
      id: row.id,
      tenant_id: row.tenant_id,
      item_id: row.item_id,
      item_name: row.item_name ?? undefined,
      qty: row.qty,
      status: row.status,
      created_by: row.created_by,
      created_at: row.created_at,
    }));
  }

  updateOrderStatus(
    tenantId: TenantId,
    id: string,
    status: OrderDto['status'],
  ): OrderDto | null {
    this.sqlite.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.sqlite.db
        .prepare(
          `SELECT o.id, o.tenant_id, o.item_id, i.name AS item_name, o.qty, o.status, o.created_by, o.created_at
           FROM orders o
           LEFT JOIN items i ON i.id = o.item_id AND i.tenant_id = o.tenant_id
           WHERE o.tenant_id = ? AND o.id = ?`,
        )
        .get(tenantId, id) as unknown as RawOrderRow | undefined;

      if (!existing) {
        this.sqlite.db.exec('ROLLBACK');
        return null;
      }

      const now = new Date().toISOString();
      if (existing.status !== 'cancelled' && status === 'cancelled') {
        this.sqlite.db
          .prepare(
            `UPDATE items SET stock = stock + ?, updated_at = ? WHERE tenant_id = ? AND id = ?`,
          )
          .run(existing.qty, now, tenantId, existing.item_id);
      } else if (existing.status === 'cancelled' && status !== 'cancelled') {
        const item = this.findItemById(tenantId, existing.item_id);
        if (!item || item.stock < existing.qty) {
          throw new BadRequestException({
            code: 'INSUFFICIENT_STOCK',
            message: '재고가 부족하여 취소된 주문을 다시 확정할 수 없습니다.',
          });
        }
        this.sqlite.db
          .prepare(
            `UPDATE items SET stock = stock - ?, updated_at = ? WHERE tenant_id = ? AND id = ?`,
          )
          .run(existing.qty, now, tenantId, existing.item_id);
      }

      this.sqlite.db
        .prepare('UPDATE orders SET status = ? WHERE tenant_id = ? AND id = ?')
        .run(status, tenantId, id);

      this.sqlite.db.exec('COMMIT');

      return {
        id: existing.id,
        tenant_id: existing.tenant_id,
        item_id: existing.item_id,
        item_name: existing.item_name ?? undefined,
        qty: existing.qty,
        status,
        created_by: existing.created_by,
        created_at: existing.created_at,
      };
    } catch (err) {
      this.sqlite.db.exec('ROLLBACK');
      throw err;
    }
  }

  createOrder(tenantId: TenantId, createdBy: string, dto: CreateOrderDto): OrderDto {
    this.sqlite.db.exec('BEGIN IMMEDIATE');
    try {
      const item = this.findItemById(tenantId, dto.item_id);
      if (!item) {
        throw new NotFoundException({
          code: 'ITEM_NOT_FOUND',
          message: `현재 테넌트(${tenantId})에서 품목 ${dto.item_id}를 찾을 수 없습니다.`,
        });
      }
      if (item.stock < dto.qty) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_STOCK',
          message: `재고가 부족합니다. 현재 재고는 ${item.stock}개입니다.`,
        });
      }

      const now = new Date().toISOString();
      this.sqlite.db
        .prepare(
          `UPDATE items
           SET stock = stock - ?, updated_at = ?
           WHERE tenant_id = ? AND id = ?`,
        )
        .run(dto.qty, now, tenantId, dto.item_id);

      const prefix = tenantId === 'tenant-a' ? 'ORD-A' : 'ORD-B';
      const orderId = `${prefix}${randomUUID().slice(0, 6).toUpperCase()}`;

      this.sqlite.db
        .prepare(
          `INSERT INTO orders (id, tenant_id, item_id, qty, status, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(orderId, tenantId, dto.item_id, dto.qty, 'confirmed', createdBy, now);

      this.sqlite.db.exec('COMMIT');

      return {
        id: orderId,
        tenant_id: tenantId,
        item_id: dto.item_id,
        item_name: item.name,
        qty: dto.qty,
        status: 'confirmed',
        created_by: createdBy,
        created_at: now,
      };
    } catch (err) {
      this.sqlite.db.exec('ROLLBACK');
      throw err;
    }
  }

  deleteOrder(tenantId: TenantId, id: string): boolean {
    const result = this.sqlite.db
      .prepare('DELETE FROM orders WHERE tenant_id = ? AND id = ?')
      .run(tenantId, id);
    return Number(result.changes) > 0;
  }
}
