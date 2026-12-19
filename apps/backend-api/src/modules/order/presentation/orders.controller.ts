import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { ApiResponse, OrderDto } from '@repo/shared-types';
import type { TenantContext } from '../../../shared/domain/tenant-context';
import {
  CurrentTenant,
  HumanOnly,
  RequireRoles,
} from '../../../shared/infrastructure/security/auth.decorators';
import { JwtAuthGuard } from '../../../shared/infrastructure/security/jwt-auth.guard';
import { OrderService } from '../application/order.service';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(@Inject(OrderService) private readonly orders: OrderService) {}

  @Get()
  @RequireRoles('viewer', 'staff', 'admin')
  list(
    @CurrentTenant() ctx: TenantContext,
    @Query('status') status?: string,
  ): ApiResponse<OrderDto[]> {
    return { ok: true, data: this.orders.listOrders(ctx, status) };
  }

  @Post()
  @RequireRoles('staff', 'admin')
  create(@CurrentTenant() ctx: TenantContext, @Body() body: unknown): ApiResponse<OrderDto> {
    return { ok: true, data: this.orders.createOrder(ctx, body) };
  }

  @Patch(':id')
  @RequireRoles('staff', 'admin')
  updateStatus(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() body: unknown,
  ): ApiResponse<OrderDto> {
    return { ok: true, data: this.orders.updateOrderStatus(ctx, id, body) };
  }

  @Delete(':id')
  @RequireRoles('admin')
  @HumanOnly()
  remove(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
  ): ApiResponse<{ deleted: true; id: string }> {
    return { ok: true, data: this.orders.deleteOrder(ctx, id) };
  }
}
