import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CreateOrderSchema,
  type OrderDto,
  OrderStatusSchema,
  UpdateOrderStatusSchema,
} from '@repo/shared-types';
import type { TenantContext } from '../../../shared/domain/tenant-context';
import { ORDER_REPOSITORY, type OrderRepository } from '../domain/order.repository.port';

@Injectable()
export class OrderService {
  constructor(@Inject(ORDER_REPOSITORY) private readonly orders: OrderRepository) {}

  listOrders(ctx: TenantContext, status?: string): OrderDto[] {
    if (status) {
      const parsed = OrderStatusSchema.safeParse(status);
      if (!parsed.success) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `지원하지 않는 주문 상태입니다: ${status}`,
        });
      }
      return this.orders.listOrders(ctx.tenantId, parsed.data);
    }
    return this.orders.listOrders(ctx.tenantId);
  }

  createOrder(ctx: TenantContext, body: unknown): OrderDto {
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    return this.orders.createOrder(ctx.tenantId, ctx.sub, parsed.data);
  }

  updateOrderStatus(ctx: TenantContext, id: string, body: unknown): OrderDto {
    const parsed = UpdateOrderStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    const updated = this.orders.updateOrderStatus(ctx.tenantId, id, parsed.data.status);
    if (!updated) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 주문 ${id}를 찾을 수 없습니다.`,
      });
    }
    return updated;
  }

  deleteOrder(ctx: TenantContext, id: string): { deleted: true; id: string } {
    const removed = this.orders.deleteOrder(ctx.tenantId, id);
    if (!removed) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: `현재 테넌트(${ctx.tenantId})에서 주문 ${id}를 찾을 수 없습니다.`,
      });
    }
    return { deleted: true, id };
  }
}
