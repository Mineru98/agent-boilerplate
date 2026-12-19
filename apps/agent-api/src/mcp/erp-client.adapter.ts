import { Injectable } from '@nestjs/common';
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

function makeErpError(status: number, code: string, message: string): ErpCallError {
  const err = new Error(message) as ErpCallError;
  err.status = status;
  err.code = code;
  return err;
}

@Injectable()
export class HttpErpAdapter implements ErpPort {
  private readonly baseUrl: string;

  constructor() {
    this.baseUrl = (process.env.BACKEND_API_URL || 'http://localhost:3001').replace(/\/+$/, '');
  }

  async listItems(
    rawToken: string,
    opts?: { query?: string; lowStockOnly?: boolean },
  ): Promise<ItemDto[]> {
    const params = new URLSearchParams();
    if (opts?.query) params.set('q', opts.query);
    if (opts?.lowStockOnly) params.set('low_stock_only', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this.request<ItemDto[]>(`/items${qs}`, { method: 'GET', rawToken });
  }

  async listOrders(rawToken: string, status?: OrderStatus): Promise<OrderDto[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.request<OrderDto[]>(`/orders${qs}`, { method: 'GET', rawToken });
  }

  async getInventorySummary(rawToken: string): Promise<InventorySummaryDto> {
    return this.request<InventorySummaryDto>('/items/summary', { method: 'GET', rawToken });
  }

  async createOrder(
    rawToken: string,
    input: { item_id: string; qty: number },
  ): Promise<OrderDto> {
    return this.request<OrderDto>('/orders', {
      method: 'POST',
      rawToken,
      body: input,
    });
  }

  async updateOrderStatus(
    rawToken: string,
    input: { order_id: string; status: OrderStatus },
  ): Promise<OrderDto> {
    return this.request<OrderDto>(`/orders/${encodeURIComponent(input.order_id)}`, {
      method: 'PATCH',
      rawToken,
      body: { status: input.status },
    });
  }

  async createItem(
    rawToken: string,
    input: { name: string; stock: number; price: number },
  ): Promise<ItemDto> {
    return this.request<ItemDto>('/items', {
      method: 'POST',
      rawToken,
      body: input,
    });
  }

  async updateItemStock(
    rawToken: string,
    input: { item_id: string; stock?: number; delta?: number },
  ): Promise<ItemDto> {
    const body: Record<string, number> = {};
    if (input.stock !== undefined) body.stock = input.stock;
    if (input.delta !== undefined) body.delta = input.delta;
    return this.request<ItemDto>(`/items/${encodeURIComponent(input.item_id)}`, {
      method: 'PATCH',
      rawToken,
      body,
    });
  }

  private async request<T>(
    path: string,
    opts: { method: string; rawToken: string; body?: unknown },
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: opts.method,
      headers: {
        Authorization: `Bearer ${opts.rawToken}`,
        'Content-Type': 'application/json',
        'X-Actor-Type': 'agent',
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });

    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      data?: T;
      message?: string;
      code?: string;
      error?: { code?: string; message?: string };
    };

    if (!res.ok || payload.ok === false) {
      const code = payload.error?.code || payload.code || 'ERP_ERROR';
      const message =
        payload.error?.message || payload.message || `ERP API 요청 실패 (${res.status})`;
      throw makeErpError(res.status, code, message);
    }

    return payload.data as T;
  }
}
