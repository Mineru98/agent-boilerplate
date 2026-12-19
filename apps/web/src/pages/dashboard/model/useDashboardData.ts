import type { ItemDto, OrderDto } from '@repo/shared-types';
import { useCallback, useEffect, useState } from 'react';
import { itemApi } from '@/entities/item';
import { orderApi } from '@/entities/order';
import { useToast } from '@/shared/ui';

export function useDashboardData(token: string) {
  const { showToast } = useToast();
  const [items, setItems] = useState<ItemDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [nextItems, nextOrders] = await Promise.all([
        itemApi.list(token),
        orderApi.list(token),
      ]);
      setItems(nextItems);
      setOrders(nextOrders);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '데이터를 불러오지 못했습니다.', 'danger');
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const handleExternalChange = () => {
      void reload();
    };
    window.addEventListener('erp:data-changed', handleExternalChange);
    return () => window.removeEventListener('erp:data-changed', handleExternalChange);
  }, [reload]);

  return { items, orders, loading, reload };
}
