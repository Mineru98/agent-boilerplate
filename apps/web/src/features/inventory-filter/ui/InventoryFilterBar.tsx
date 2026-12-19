import { FilterPillGroup, type FilterPillOption } from '@/shared/ui';
import type { InventoryScope, ItemSortOption } from '../model/useInventoryFilter';

export interface InventoryFilterBarProps {
  scope: InventoryScope;
  onScopeChange: (scope: InventoryScope) => void;
  lowStockCount: number;
  sortBy: ItemSortOption;
  onSortChange: (sort: ItemSortOption) => void;
}

export function InventoryFilterBar({
  scope,
  onScopeChange,
  lowStockCount,
  sortBy,
  onSortChange,
}: InventoryFilterBarProps) {
  const options: readonly FilterPillOption<InventoryScope>[] = [
    { value: 'all', label: '전체 품목' },
    { value: 'low-stock', label: `재고 부족 (${lowStockCount})` },
  ];

  return (
    <div className="filter-bar">
      <FilterPillGroup options={options} value={scope} onChange={onScopeChange} />
      <select
        className="tds-select"
        aria-label="품목 정렬"
        value={sortBy}
        onChange={(e) => onSortChange(e.target.value as ItemSortOption)}
      >
        <option value="default">기본순</option>
        <option value="stock-asc">재고 적은순</option>
        <option value="price-desc">단가 높은순</option>
      </select>
    </div>
  );
}
