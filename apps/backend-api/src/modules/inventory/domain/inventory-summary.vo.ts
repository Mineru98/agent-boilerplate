import type { InventorySummaryDto, ItemDto, OrderDto, TenantId } from '@repo/shared-types';
import { LOW_STOCK_THRESHOLD } from './item.entity';

export function buildInventorySummary(
  tenantId: TenantId,
  items: readonly ItemDto[],
  orders: readonly OrderDto[],
): InventorySummaryDto {
  const lowStockItems = items.filter((item) => item.stock <= LOW_STOCK_THRESHOLD);

  return {
    tenant_id: tenantId,
    item_count: items.length,
    total_stock: items.reduce((sum, item) => sum + item.stock, 0),
    total_asset_value: items.reduce((sum, item) => sum + item.stock * item.price, 0),
    low_stock_threshold: LOW_STOCK_THRESHOLD,
    low_stock_items: lowStockItems,
    order_counts: {
      total: orders.length,
      confirmed: orders.filter((o) => o.status === 'confirmed').length,
      pending: orders.filter((o) => o.status === 'pending').length,
      cancelled: orders.filter((o) => o.status === 'cancelled').length,
    },
  };
}
