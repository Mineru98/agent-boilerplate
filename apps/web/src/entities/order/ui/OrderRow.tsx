import type { OrderDto } from '@repo/shared-types';
import { ListRow } from '@repo/ui';
import type { ReactNode } from 'react';
import { OrderStatusBadge } from './OrderStatusBadge';

export interface OrderRowProps {
  order: OrderDto;
  actions?: ReactNode;
}

export function OrderRow({ order, actions }: OrderRowProps) {
  return (
    <ListRow
      title={`${order.item_name ?? order.item_id} × ${order.qty}개`}
      subtitle={`${order.id} · 담당 ${order.created_by}`}
      right={
        <>
          <OrderStatusBadge status={order.status} />
          {actions}
        </>
      }
    />
  );
}
