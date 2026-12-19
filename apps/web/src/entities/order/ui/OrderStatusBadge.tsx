import type { OrderStatus } from '@repo/shared-types';
import { Badge } from '@repo/ui';
import { ORDER_STATUS_META } from '../model/status';

export interface OrderStatusBadgeProps {
  status: OrderStatus;
}

export function OrderStatusBadge({ status }: OrderStatusBadgeProps) {
  const meta = ORDER_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
