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
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CurrentTenant,
  HumanOnly,
  RequireRoles,
  type TenantContext,
} from '../auth/tenant-context.decorator';
import { ErpService } from './erp.service';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(@Inject(ErpService) private readonly erp: ErpService) {}

  @Get()
  @RequireRoles('viewer', 'staff', 'admin')
  list(
    @CurrentTenant() ctx: TenantContext,
    @Query('status') status?: string,
  ): ApiResponse<OrderDto[]> {
    return { ok: true, data: this.erp.listOrders(ctx, status) };
  }

  @Post()
  @RequireRoles('staff', 'admin')
  create(@CurrentTenant() ctx: TenantContext, @Body() body: unknown): ApiResponse<OrderDto> {
    return { ok: true, data: this.erp.createOrder(ctx, body) };
  }

  @Patch(':id')
  @RequireRoles('staff', 'admin')
  updateStatus(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() body: unknown,
  ): ApiResponse<OrderDto> {
    return { ok: true, data: this.erp.updateOrderStatus(ctx, id, body) };
  }

  @Delete(':id')
  @RequireRoles('admin')
  @HumanOnly()
  remove(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
  ): ApiResponse<{ deleted: true; id: string }> {
    return { ok: true, data: this.erp.deleteOrder(ctx, id) };
  }
}
