import type { OrderDto } from '@repo/shared-types';
import { Badge, Button, Card, EmptyState } from '@repo/ui';
import { OrderRow, type OrderStatusFilter } from '@/entities/order';
import type { RolePermissions } from '@/entities/session';
import { OrderFilterBar } from '@/features/order-filter';
import { SectionCardHeader } from '@/shared/ui';

export interface OrdersPanelProps {
  orders: readonly OrderDto[];
  totalCount: number;
  permissions: RolePermissions;
  statusFilter: OrderStatusFilter;
  onStatusFilterChange: (status: OrderStatusFilter) => void;
  onCancelOrder: (order: OrderDto) => void;
  onDeleteOrder: (order: OrderDto) => void;
}

export function OrdersPanel({
  orders,
  totalCount,
  permissions,
  statusFilter,
  onStatusFilterChange,
  onCancelOrder,
  onDeleteOrder,
}: OrdersPanelProps) {
  return (
    <Card id="tour-orders-card">
      <SectionCardHeader
        title="최근 주문 내역"
        subtitle="주문 승인 시 품목 재고가 자동으로 차감됩니다"
        right={<Badge tone="neutral">{totalCount}건</Badge>}
      />

      <OrderFilterBar value={statusFilter} onChange={onStatusFilterChange} />

      {orders.length === 0 ? (
        <EmptyState
          icon="0"
          title="표시할 주문이 없습니다"
          description="품목 목록의 주문 버튼이나 우측 하단 AI 어시스턴트로 새 주문을 생성해 보세요."
        />
      ) : (
        <div>
          {orders.map((order) => (
            <OrderRow
              key={order.id}
              order={order}
              actions={
                <>
                  {permissions.canCreateOrder && order.status !== 'cancelled' ? (
                    <Button size="sm" variant="ghost" onClick={() => onCancelOrder(order)}>
                      주문 취소
                    </Button>
                  ) : null}
                  {permissions.canManageItems ? (
                    <Button size="sm" variant="danger" onClick={() => onDeleteOrder(order)}>
                      삭제
                    </Button>
                  ) : null}
                </>
              }
            />
          ))}
        </div>
      )}
    </Card>
  );
}
