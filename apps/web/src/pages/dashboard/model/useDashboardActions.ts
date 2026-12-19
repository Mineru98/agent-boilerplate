import type { ItemDto, OrderDto } from '@repo/shared-types';
import { useCallback } from 'react';
import { itemApi, type CreateItemPayload } from '@/entities/item';
import { orderApi } from '@/entities/order';
import type { DeleteTarget } from '@/features/delete-confirmation';
import { useToast } from '@/shared/ui';

export function useDashboardActions(token: string, reload: () => Promise<void>) {
  const { showToast } = useToast();

  const createItem = useCallback(
    async (payload: CreateItemPayload): Promise<boolean> => {
      try {
        await itemApi.create(token, payload);
        showToast('새 품목을 등록했습니다.', 'success');
        await reload();
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : '품목 등록에 실패했습니다.', 'danger');
        return false;
      }
    },
    [token, reload, showToast],
  );

  const updateStock = useCallback(
    async (item: ItemDto, stock: number): Promise<boolean> => {
      try {
        await itemApi.updateStock(token, item.id, { stock });
        showToast(`${item.name} 재고를 수정했습니다.`, 'success');
        await reload();
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : '재고 수정에 실패했습니다.', 'danger');
        return false;
      }
    },
    [token, reload, showToast],
  );

  const quickRestock = useCallback(
    async (item: ItemDto, delta: number): Promise<void> => {
      try {
        await itemApi.updateStock(token, item.id, { delta });
        showToast(`${item.name} 재고를 +${delta}개 입고했습니다.`, 'success');
        await reload();
      } catch (err) {
        showToast(err instanceof Error ? err.message : '입고 처리에 실패했습니다.', 'danger');
      }
    },
    [token, reload, showToast],
  );

  const createOrder = useCallback(
    async (item: ItemDto, qty: number): Promise<boolean> => {
      try {
        await orderApi.create(token, { item_id: item.id, qty });
        showToast(`${item.name} 주문을 접수했습니다.`, 'success');
        await reload();
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : '주문 생성에 실패했습니다.', 'danger');
        return false;
      }
    },
    [token, reload, showToast],
  );

  const cancelOrder = useCallback(
    async (order: OrderDto): Promise<void> => {
      try {
        await orderApi.updateStatus(token, order.id, 'cancelled');
        showToast(`주문 ${order.id}를 취소하고 재고를 복구했습니다.`, 'warning');
        await reload();
      } catch (err) {
        showToast(err instanceof Error ? err.message : '주문 상태 변경에 실패했습니다.', 'danger');
      }
    },
    [token, reload, showToast],
  );

  const confirmDelete = useCallback(
    async (target: DeleteTarget): Promise<boolean> => {
      try {
        if (target.kind === 'item') {
          await itemApi.remove(token, target.item.id);
          showToast(`${target.item.name} 품목을 삭제했습니다.`, 'warning');
        } else {
          await orderApi.remove(token, target.order.id);
          showToast(`주문 ${target.order.id}를 삭제했습니다.`, 'warning');
        }
        await reload();
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : '삭제에 실패했습니다.', 'danger');
        return false;
      }
    },
    [token, reload, showToast],
  );

  return {
    createItem,
    updateStock,
    quickRestock,
    createOrder,
    cancelOrder,
    confirmDelete,
  };
}
