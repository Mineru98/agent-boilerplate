import type { ItemDto, JwtClaims } from '@repo/shared-types';
import { Button } from '@repo/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { computeInventoryMetrics, type CreateItemPayload } from '@/entities/item';
import { resolveRolePermissions, ROLE_LABELS, useSession } from '@/entities/session';
import { DeleteConfirmSheet, type DeleteTarget } from '@/features/delete-confirmation';
import { CreateItemSheet } from '@/features/inventory-create';
import { ExportCsvButton } from '@/features/inventory-export';
import { useInventoryFilter } from '@/features/inventory-filter';
import { EditStockSheet } from '@/features/inventory-stock';
import { CreateOrderSheet } from '@/features/order-create';
import { useOrderFilter } from '@/features/order-filter';
import { useToast } from '@/shared/ui';
import { InventoryPanel } from '@/widgets/inventory-panel';
import { KpiSummaryStrip } from '@/widgets/kpi-strip';
import { OrdersPanel } from '@/widgets/orders-panel';
import { SPOTLIGHT_STEPS, SpotlightTour, TOUR_STORAGE_KEY } from '@/widgets/spotlight-tour';
import { Topbar } from '@/widgets/topbar';
import { useDashboardActions } from '../model/useDashboardActions';
import { useDashboardData } from '../model/useDashboardData';
import './dashboard-page.css';

interface DashboardContentProps {
  token: string;
  claims: JwtClaims;
}

function DashboardContent({ token, claims }: DashboardContentProps) {
  const { activePreset, presets, loginWithPreset, logout } = useSession();
  const { showToast } = useToast();

  const { items, orders, loading, reload } = useDashboardData(token);
  const actions = useDashboardActions(token, reload);
  const inventoryFilter = useInventoryFilter(items);
  const orderFilter = useOrderFilter(orders);

  const [tourOpen, setTourOpen] = useState(false);
  const [createItemOpen, setCreateItemOpen] = useState(false);
  const [editItem, setEditItem] = useState<ItemDto | null>(null);
  const [orderTarget, setOrderTarget] = useState<ItemDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const { setSearchQuery } = inventoryFilter;
  useEffect(() => {
    setSearchQuery('');
    if (window.localStorage.getItem(TOUR_STORAGE_KEY) !== 'true') {
      const timer = window.setTimeout(() => setTourOpen(true), 280);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [token, setSearchQuery]);

  const metrics = useMemo(() => computeInventoryMetrics(items), [items]);
  const permissions = useMemo(() => resolveRolePermissions(claims), [claims]);

  const companyName = activePreset?.company ?? claims.tenant_id;
  const userName = activePreset?.name ?? claims.sub;
  const userTitle = activePreset?.title ?? ROLE_LABELS[claims.role];

  const handleCreateItem = async (payload: CreateItemPayload) => {
    if (await actions.createItem(payload)) {
      setCreateItemOpen(false);
    }
  };

  const handleUpdateStock = async (item: ItemDto, stock: number) => {
    if (await actions.updateStock(item, stock)) {
      setEditItem(null);
    }
  };

  const handleCreateOrder = async (item: ItemDto, qty: number) => {
    if (await actions.createOrder(item, qty)) {
      setOrderTarget(null);
    }
  };

  const handleConfirmDelete = async (target: DeleteTarget) => {
    if (await actions.confirmDelete(target)) {
      setDeleteTarget(null);
    }
  };

  const handleTourFinish = useCallback(
    (skipped: boolean) => {
      setTourOpen(false);
      window.localStorage.setItem(TOUR_STORAGE_KEY, 'true');
      showToast(
        skipped
          ? '가이드를 건너뛰었습니다. 상단 가이드 투어 버튼으로 언제든 다시 볼 수 있습니다.'
          : '가이드를 완료했습니다. 바로 업무를 시작해 보세요.',
        skipped ? 'info' : 'success',
      );
    },
    [showToast],
  );

  return (
    <div className="app-shell">
      <Topbar
        claims={claims}
        activePreset={activePreset}
        presets={presets}
        onOpenTour={() => setTourOpen(true)}
        onSwitchPreset={loginWithPreset}
        onLogout={() => {
          setTourOpen(false);
          logout();
        }}
      />

      <main className="main-content">
        <div className="page-head">
          <div>
            <h1 className="tds-title">{companyName} 재고·주문 현황</h1>
            <p className="tds-body" style={{ marginTop: 4 }}>
              {userName} {userTitle}님 ({ROLE_LABELS[claims.role]}) 권한으로 접속 중입니다.
            </p>
          </div>
          <div className="page-head__actions">
            <ExportCsvButton
              items={inventoryFilter.filteredItems}
              tenantId={claims.tenant_id}
              onExported={() => showToast('현재 재고 목록을 CSV로 내보냈습니다.', 'info')}
            />
            {permissions.canManageItems ? (
              <Button size="md" onClick={() => setCreateItemOpen(true)}>
                + 새 품목 등록
              </Button>
            ) : null}
          </div>
        </div>

        <KpiSummaryStrip companyName={companyName} metrics={metrics} orderCount={orders.length} />

        <div className="erp-grid">
          <InventoryPanel
            items={inventoryFilter.filteredItems}
            loading={loading}
            lowStockCount={metrics.lowStockCount}
            permissions={permissions}
            searchQuery={inventoryFilter.searchQuery}
            onSearchChange={inventoryFilter.setSearchQuery}
            scope={inventoryFilter.scope}
            onScopeChange={inventoryFilter.setScope}
            sortBy={inventoryFilter.sortBy}
            onSortChange={inventoryFilter.setSortBy}
            onOrderItem={setOrderTarget}
            onQuickRestock={(item, delta) => void actions.quickRestock(item, delta)}
            onEditStock={setEditItem}
            onDeleteItem={(item) => setDeleteTarget({ kind: 'item', item })}
          />

          <OrdersPanel
            orders={orderFilter.filteredOrders}
            totalCount={orders.length}
            permissions={permissions}
            statusFilter={orderFilter.statusFilter}
            onStatusFilterChange={orderFilter.setStatusFilter}
            onCancelOrder={(order) => void actions.cancelOrder(order)}
            onDeleteOrder={(order) => setDeleteTarget({ kind: 'order', order })}
          />
        </div>
      </main>

      <CreateItemSheet
        open={createItemOpen}
        companyName={companyName}
        onClose={() => setCreateItemOpen(false)}
        onSubmit={handleCreateItem}
      />
      <EditStockSheet
        item={editItem}
        onClose={() => setEditItem(null)}
        onSubmit={handleUpdateStock}
      />
      <CreateOrderSheet
        item={orderTarget}
        onClose={() => setOrderTarget(null)}
        onSubmit={handleCreateOrder}
      />
      <DeleteConfirmSheet
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
      <SpotlightTour open={tourOpen} steps={SPOTLIGHT_STEPS} onFinish={handleTourFinish} />
    </div>
  );
}

export function DashboardPage() {
  const { token, claims } = useSession();
  if (!token || !claims) return null;
  return <DashboardContent token={token} claims={claims} />;
}
