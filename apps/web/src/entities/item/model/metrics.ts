import type { ItemDto } from '@repo/shared-types';

export const LOW_STOCK_THRESHOLD = 10;

export interface InventoryMetrics {
  itemCount: number;
  totalStock: number;
  lowStockCount: number;
  totalAssetValue: number;
}

export function isLowStockItem(item: Pick<ItemDto, 'stock'>): boolean {
  return item.stock <= LOW_STOCK_THRESHOLD;
}

export function computeInventoryMetrics(items: readonly ItemDto[]): InventoryMetrics {
  let totalStock = 0;
  let lowStockCount = 0;
  let totalAssetValue = 0;

  for (const item of items) {
    totalStock += item.stock;
    totalAssetValue += item.stock * item.price;
    if (isLowStockItem(item)) {
      lowStockCount += 1;
    }
  }

  return {
    itemCount: items.length,
    totalStock,
    lowStockCount,
    totalAssetValue,
  };
}
