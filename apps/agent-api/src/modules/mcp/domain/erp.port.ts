import type { InventorySummaryDto, ItemDto, OrderDto, OrderStatus } from '@repo/shared-types';

export interface ErpCallError extends Error {
  status: number;
  code: string;
}

export interface ErpPort {
  listItems(
    rawToken: string,
    opts?: { query?: string; lowStockOnly?: boolean },
  ): Promise<ItemDto[]>;
  listOrders(rawToken: string, status?: OrderStatus): Promise<OrderDto[]>;
  getInventorySummary(rawToken: string): Promise<InventorySummaryDto>;
  createOrder(rawToken: string, input: { item_id: string; qty: number }): Promise<OrderDto>;
  updateOrderStatus(
    rawToken: string,
    input: { order_id: string; status: OrderStatus },
  ): Promise<OrderDto>;
  createItem(
    rawToken: string,
    input: { name: string; stock: number; price: number },
  ): Promise<ItemDto>;
  updateItemStock(
    rawToken: string,
    input: { item_id: string; stock?: number; delta?: number },
  ): Promise<ItemDto>;
}

export const ERP_PORT = Symbol('ERP_PORT');
