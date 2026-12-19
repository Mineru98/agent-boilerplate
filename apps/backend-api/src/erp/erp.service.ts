import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CreateItemSchema,
  CreateOrderSchema,
  type InventorySummaryDto,
  type ItemDto,
  type OrderDto,
  OrderStatusSchema,
  UpdateItemSchema,
  UpdateOrderStatusSchema,
} from '@repo/shared-types';
import type { TenantContext } from '../auth/tenant-context.decorator';
import { ERP_REPOSITORY, type ErpRepository } from './erp.repository';

@Injectable()
export class ErpService {
  constructor(@Inject(ERP_REPOSITORY) private readonly repo: ErpRepository) {}

  listItems(ctx: TenantContext, opts?: { query?: string; lowStockOnly?: boolean }): ItemDto[] {
    return this.repo.listItems(ctx.tenantId, opts);
  }

  getInventorySummary(ctx: TenantContext): InventorySummaryDto {
    const items = this.repo.listItems(ctx.tenantId);
    const orders = this.repo.listOrders(ctx.tenantId);
    const threshold = 10;
    const lowStockItems = items.filter((item) => item.stock <= threshold);

    return {
      tenant_id: ctx.tenantId,
      item_count: items.length,
      total_stock: items.reduce((sum, item) => sum + item.stock, 0),
      total_asset_value: items.reduce((sum, item) => sum + item.stock * item.price, 0),
      low_stock_threshold: threshold,
      low_stock_items: lowStockItems,
      order_counts: {
        total: orders.length,
        confirmed: orders.filter((o) => o.status === 'confirmed').length,
        pending: orders.filter((o) => o.status === 'pending').length,
        cancelled: orders.filter((o) => o.status === 'cancelled').length,
      },
    };
  }

  getItem(ctx: TenantContext, id: string): ItemDto {
    const item = this.repo.findItemById(ctx.tenantId, id);
    if (!item) {
      throw new NotFoundException({
        code: 'ITEM_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 품목 ${id}를 찾을 수 없습니다.`,
      });
    }
    return item;
  }

  createItem(ctx: TenantContext, body: unknown): ItemDto {
    const parsed = CreateItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    return this.repo.createItem(ctx.tenantId, parsed.data);
  }

  updateItem(ctx: TenantContext, id: string, body: unknown): ItemDto {
    const parsed = UpdateItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    const updated = this.repo.updateItem(ctx.tenantId, id, parsed.data);
    if (!updated) {
      throw new NotFoundException({
        code: 'ITEM_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 품목 ${id}를 찾을 수 없습니다.`,
      });
    }
    return updated;
  }

  deleteItem(ctx: TenantContext, id: string): { deleted: true; id: string } {
    const removed = this.repo.deleteItem(ctx.tenantId, id);
    if (!removed) {
      throw new NotFoundException({
        code: 'ITEM_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 품목 ${id}를 찾을 수 없습니다.`,
      });
    }
    return { deleted: true, id };
  }

  listOrders(ctx: TenantContext, status?: string): OrderDto[] {
    if (status) {
      const parsed = OrderStatusSchema.safeParse(status);
      if (!parsed.success) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `지원하지 않는 주문 상태입니다: ${status}`,
        });
      }
      return this.repo.listOrders(ctx.tenantId, parsed.data);
    }
    return this.repo.listOrders(ctx.tenantId);
  }

  createOrder(ctx: TenantContext, body: unknown): OrderDto {
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    return this.repo.createOrder(ctx.tenantId, ctx.sub, parsed.data);
  }

  updateOrderStatus(ctx: TenantContext, id: string, body: unknown): OrderDto {
    const parsed = UpdateOrderStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    const updated = this.repo.updateOrderStatus(ctx.tenantId, id, parsed.data.status);
    if (!updated) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 주문 ${id}를 찾을 수 없습니다.`,
      });
    }
    return updated;
  }

  deleteOrder(ctx: TenantContext, id: string): { deleted: true; id: string } {
    const removed = this.repo.deleteOrder(ctx.tenantId, id);
    if (!removed) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 주문 ${id}를 찾을 수 없습니다.`,
      });
    }
    return { deleted: true, id };
  }
}
