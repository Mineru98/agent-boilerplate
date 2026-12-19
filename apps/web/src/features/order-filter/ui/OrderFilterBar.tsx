import { ORDER_FILTER_OPTIONS, type OrderStatusFilter } from '@/entities/order';
import { FilterPillGroup } from '@/shared/ui';

export interface OrderFilterBarProps {
  value: OrderStatusFilter;
  onChange: (status: OrderStatusFilter) => void;
}

export function OrderFilterBar({ value, onChange }: OrderFilterBarProps) {
  return (
    <div className="filter-bar">
      <FilterPillGroup options={ORDER_FILTER_OPTIONS} value={value} onChange={onChange} />
    </div>
  );
}
