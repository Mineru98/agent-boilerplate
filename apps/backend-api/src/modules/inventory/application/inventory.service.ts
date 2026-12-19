import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CreateItemSchema,
  type InventorySummaryDto,
  type ItemDto,
  UpdateItemSchema,
} from '@repo/shared-types';
import type { TenantContext } from '../../../shared/domain/tenant-context';
import { ORDER_REPOSITORY, type OrderRepository } from '../../order/domain/order.repository.port';
import { buildInventorySummary } from '../domain/inventory-summary.vo';
import {
  ITEM_REPOSITORY,
  type ItemQueryOptions,
  type ItemRepository,
} from '../domain/item.repository.port';

@Injectable()
export class InventoryService {
  constructor(
    @Inject(ITEM_REPOSITORY) private readonly items: ItemRepository,
    @Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository,
  ) {}

  listItems(ctx: TenantContext, opts?: ItemQueryOptions): ItemDto[] {
    return this.items.listItems(ctx.tenantId, opts);
  }

  getInventorySummary(ctx: TenantContext): InventorySummaryDto {
    const items = this.items.listItems(ctx.tenantId);
    const orders = this.orders.listOrders(ctx.tenantId);
    return buildInventorySummary(ctx.tenantId, items, orders);
  }

  getItem(ctx: TenantContext, id: string): ItemDto {
    const item = this.items.findItemById(ctx.tenantId, id);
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
    return this.items.createItem(ctx.tenantId, parsed.data);
  }

  updateItem(ctx: TenantContext, id: string, body: unknown): ItemDto {
    const parsed = UpdateItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    const updated = this.items.updateItem(ctx.tenantId, id, parsed.data);
    if (!updated) {
      throw new NotFoundException({
        code: 'ITEM_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 품목 ${id}를 찾을 수 없습니다.`,
      });
    }
    return updated;
  }

  deleteItem(ctx: TenantContext, id: string): { deleted: true; id: string } {
    const removed = this.items.deleteItem(ctx.tenantId, id);
    if (!removed) {
      throw new NotFoundException({
        code: 'ITEM_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 품목 ${id}를 찾을 수 없습니다.`,
      });
    }
    return { deleted: true, id };
  }
}
