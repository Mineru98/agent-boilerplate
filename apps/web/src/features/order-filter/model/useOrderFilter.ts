import type { OrderDto } from '@repo/shared-types';
import { useMemo, useState } from 'react';
import type { OrderStatusFilter } from '@/entities/order';

export function useOrderFilter(orders: readonly OrderDto[]) {
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('all');

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  return {
    statusFilter,
    setStatusFilter,
    filteredOrders,
  };
}
