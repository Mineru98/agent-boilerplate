import type { ItemDto } from '@repo/shared-types';
import { useMemo, useState } from 'react';
import { isLowStockItem } from '@/entities/item';

export type ItemSortOption = 'default' | 'stock-asc' | 'price-desc';
export type InventoryScope = 'all' | 'low-stock';

export function useInventoryFilter(items: readonly ItemDto[]) {
  const [searchQuery, setSearchQuery] = useState('');
  const [scope, setScope] = useState<InventoryScope>('all');
  const [sortBy, setSortBy] = useState<ItemSortOption>('default');

  const filteredItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    let list = items;

    if (scope === 'low-stock') {
      list = list.filter(isLowStockItem);
    }
    if (normalizedQuery) {
      list = list.filter(
        (item) =>
          item.name.toLowerCase().includes(normalizedQuery) ||
          item.id.toLowerCase().includes(normalizedQuery),
      );
    }

    if (sortBy === 'stock-asc') {
      return [...list].sort((a, b) => a.stock - b.stock);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [items, searchQuery, scope, sortBy]);

  return {
    searchQuery,
    setSearchQuery,
    scope,
    setScope,
    sortBy,
    setSortBy,
    filteredItems,
  };
}
