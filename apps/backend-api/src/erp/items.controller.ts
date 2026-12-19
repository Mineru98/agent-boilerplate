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
import type { ApiResponse, InventorySummaryDto, ItemDto } from '@repo/shared-types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CurrentTenant,
  HumanOnly,
  RequireRoles,
  type TenantContext,
} from '../auth/tenant-context.decorator';
import { ErpService } from './erp.service';

@Controller('items')
@UseGuards(JwtAuthGuard)
export class ItemsController {
  constructor(@Inject(ErpService) private readonly erp: ErpService) {}

  @Get()
  @RequireRoles('viewer', 'staff', 'admin')
  list(
    @CurrentTenant() ctx: TenantContext,
    @Query('q') query?: string,
    @Query('low_stock_only') lowStockOnly?: string,
  ): ApiResponse<ItemDto[]> {
    return {
      ok: true,
      data: this.erp.listItems(ctx, {
        query,
        lowStockOnly: lowStockOnly === 'true' || lowStockOnly === '1',
      }),
    };
  }

  @Get('summary')
  @RequireRoles('viewer', 'staff', 'admin')
  summary(@CurrentTenant() ctx: TenantContext): ApiResponse<InventorySummaryDto> {
    return { ok: true, data: this.erp.getInventorySummary(ctx) };
  }

  @Get(':id')
  @RequireRoles('viewer', 'staff', 'admin')
  getOne(@CurrentTenant() ctx: TenantContext, @Param('id') id: string): ApiResponse<ItemDto> {
    return { ok: true, data: this.erp.getItem(ctx, id) };
  }

  @Post()
  @RequireRoles('admin')
  create(@CurrentTenant() ctx: TenantContext, @Body() body: unknown): ApiResponse<ItemDto> {
    return { ok: true, data: this.erp.createItem(ctx, body) };
  }

  @Patch(':id')
  @RequireRoles('admin')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() body: unknown,
  ): ApiResponse<ItemDto> {
    return { ok: true, data: this.erp.updateItem(ctx, id, body) };
  }

  @Delete(':id')
  @RequireRoles('admin')
  @HumanOnly()
  remove(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
  ): ApiResponse<{ deleted: true; id: string }> {
    return { ok: true, data: this.erp.deleteItem(ctx, id) };
  }
}
