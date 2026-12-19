import type { OrderDto, OrderStatus, TenantId } from '@repo/shared-types';
import { randomUUID } from 'node:crypto';

export type OrderStockAdjustment =
  | { kind: 'none' }
  | { kind: 'restore'; qty: number }
  | { kind: 'deduct'; qty: number };

export function generateOrderId(tenantId: TenantId): string {
  const prefix = tenantId === 'tenant-a' ? 'ORD-A' : 'ORD-B';
  return `${prefix}${randomUUID().slice(0, 6).toUpperCase()}`;
}

export function resolveOrderStatusStockAdjustment(
  currentStatus: OrderStatus,
  nextStatus: OrderStatus,
  qty: number,
): OrderStockAdjustment {
  if (currentStatus !== 'cancelled' && nextStatus === 'cancelled') {
    return { kind: 'restore', qty };
  }
  if (currentStatus === 'cancelled' && nextStatus !== 'cancelled') {
    return { kind: 'deduct', qty };
  }
  return { kind: 'none' };
}

export type OrderEntity = OrderDto;
