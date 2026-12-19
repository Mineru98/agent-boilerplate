import type { OrderDto, OrderStatus } from '@repo/shared-types';
import type { BadgeTone } from '@repo/ui';
import type { FilterPillOption } from '@/shared/ui';

export type OrderStatusFilter = 'all' | OrderDto['status'];

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  confirmed: { label: '확정', tone: 'blue' },
  pending: { label: '대기', tone: 'warning' },
  cancelled: { label: '취소', tone: 'neutral' },
};

export const ORDER_FILTER_OPTIONS: readonly FilterPillOption<OrderStatusFilter>[] = [
  { value: 'all', label: '전체' },
  { value: 'confirmed', label: '확정' },
  { value: 'pending', label: '대기' },
  { value: 'cancelled', label: '취소' },
];
