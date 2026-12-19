import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateOrderDto, OrderDto, TenantId } from '@repo/shared-types';
import { SqliteService } from '../../../shared/infrastructure/database/sqlite.service';
import { generateOrderId, resolveOrderStatusStockAdjustment } from '../domain/order.entity';
import type { OrderRepository } from '../domain/order.repository.port';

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

interface RawItemStockRow {
  id: string;
  name: string;
  stock: number;
}

@Injectable()
export class SqliteOrderRepository implements OrderRepository {
  constructor(@Inject(SqliteService) private readonly sqlite: SqliteService) {}

  private findItemForTenant(tenantId: TenantId, itemId: string): RawItemStockRow | null {
    const row = this.sqlite.db
      .prepare('SELECT id, name, stock FROM items WHERE tenant_id = ? AND id = ?')
      .get(tenantId, itemId) as unknown as RawItemStockRow | undefined;
    return row ?? null;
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

  createOrder(tenantId: TenantId, createdBy: string, dto: CreateOrderDto): OrderDto {
    this.sqlite.db.exec('BEGIN IMMEDIATE');
    try {
      const item = this.findItemForTenant(tenantId, dto.item_id);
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

      const orderId = generateOrderId(tenantId);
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
      const adjustment = resolveOrderStatusStockAdjustment(existing.status, status, existing.qty);

      if (adjustment.kind === 'restore') {
        this.sqlite.db
          .prepare(
            `UPDATE items SET stock = stock + ?, updated_at = ? WHERE tenant_id = ? AND id = ?`,
          )
          .run(adjustment.qty, now, tenantId, existing.item_id);
      } else if (adjustment.kind === 'deduct') {
        const item = this.findItemForTenant(tenantId, existing.item_id);
        if (!item || item.stock < adjustment.qty) {
          throw new BadRequestException({
            code: 'INSUFFICIENT_STOCK',
            message: '재고가 부족하여 취소된 주문을 다시 확정할 수 없습니다.',
          });
        }
        this.sqlite.db
          .prepare(
            `UPDATE items SET stock = stock - ?, updated_at = ? WHERE tenant_id = ? AND id = ?`,
          )
          .run(adjustment.qty, now, tenantId, existing.item_id);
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

  deleteOrder(tenantId: TenantId, id: string): boolean {
    const result = this.sqlite.db
      .prepare('DELETE FROM orders WHERE tenant_id = ? AND id = ?')
      .run(tenantId, id);
    return Number(result.changes) > 0;
  }
}
