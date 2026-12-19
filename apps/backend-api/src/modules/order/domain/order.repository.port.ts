import type { CreateOrderDto, OrderDto, TenantId } from '@repo/shared-types';

export interface OrderRepository {
  listOrders(tenantId: TenantId, status?: OrderDto['status']): OrderDto[];
  createOrder(tenantId: TenantId, createdBy: string, dto: CreateOrderDto): OrderDto;
  updateOrderStatus(
    tenantId: TenantId,
    id: string,
    status: OrderDto['status'],
  ): OrderDto | null;
  deleteOrder(tenantId: TenantId, id: string): boolean;
}

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');
