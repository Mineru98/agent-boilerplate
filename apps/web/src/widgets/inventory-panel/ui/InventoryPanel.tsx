import type { ItemDto } from '@repo/shared-types';
import { Button, Card, EmptyState } from '@repo/ui';
import { ItemRow } from '@/entities/item';
import type { RolePermissions } from '@/entities/session';
import {
  InventoryFilterBar,
  type InventoryScope,
  type ItemSortOption,
} from '@/features/inventory-filter';
import { RoleNoticeBanner, SectionCardHeader } from '@/shared/ui';

export interface InventoryPanelProps {
  items: readonly ItemDto[];
  loading: boolean;
  lowStockCount: number;
  permissions: RolePermissions;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  scope: InventoryScope;
  onScopeChange: (scope: InventoryScope) => void;
  sortBy: ItemSortOption;
  onSortChange: (sort: ItemSortOption) => void;
  onOrderItem: (item: ItemDto) => void;
  onQuickRestock: (item: ItemDto, delta: number) => void;
  onEditStock: (item: ItemDto) => void;
  onDeleteItem: (item: ItemDto) => void;
}

export function InventoryPanel({
  items,
  loading,
  lowStockCount,
  permissions,
  searchQuery,
  onSearchChange,
  scope,
  onScopeChange,
  sortBy,
  onSortChange,
  onOrderItem,
  onQuickRestock,
  onEditStock,
  onDeleteItem,
}: InventoryPanelProps) {
  return (
    <Card id="tour-items-card">
      <SectionCardHeader
        title="품목 및 재고"
        subtitle={`총 ${items.length}개 품목`}
        right={
          <input
            type="search"
            className="tds-input tds-input--sm"
            value={searchQuery}
            placeholder="품목명 또는 코드 검색"
            onChange={(e) => onSearchChange(e.target.value)}
          />
        }
      />

      <InventoryFilterBar
        scope={scope}
        onScopeChange={onScopeChange}
        lowStockCount={lowStockCount}
        sortBy={sortBy}
        onSortChange={onSortChange}
      />

      {permissions.noticeMessage ? <RoleNoticeBanner message={permissions.noticeMessage} /> : null}

      {loading ? (
        <EmptyState
          icon="..."
          title="품목을 불러오고 있습니다"
          description="현재 회사의 최신 재고 데이터를 조회하고 있습니다."
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="0"
          title="표시할 품목이 없습니다"
          description={
            searchQuery
              ? '검색어와 일치하는 품목이 없습니다.'
              : '새 품목을 등록해 재고 관리를 시작해 보세요.'
          }
        />
      ) : (
        <div>
          {items.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              actions={
                <>
                  {permissions.canCreateOrder ? (
                    <Button size="sm" variant="secondary" onClick={() => onOrderItem(item)}>
                      주문
                    </Button>
                  ) : null}
                  {permissions.canManageItems ? (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => onQuickRestock(item, 10)}>
                        +10 입고
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => onEditStock(item)}>
                        재고 수정
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => onDeleteItem(item)}>
                        삭제
                      </Button>
                    </>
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
