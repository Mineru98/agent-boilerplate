import type { ItemDto } from '@repo/shared-types';
import { BottomSheet, Button, Input } from '@repo/ui';
import { useEffect, useState } from 'react';

export interface CreateOrderSheetProps {
  item: ItemDto | null;
  onClose: () => void;
  onSubmit: (item: ItemDto, qty: number) => Promise<void>;
}

export function CreateOrderSheet({ item, onClose, onSubmit }: CreateOrderSheetProps) {
  const [qty, setQty] = useState('1');

  useEffect(() => {
    if (item) {
      setQty('1');
    }
  }, [item]);

  return (
    <BottomSheet
      open={Boolean(item)}
      title="새 주문 접수"
      description={item ? `${item.name} · 현재 재고 ${item.stock}개` : undefined}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button
            onClick={() => {
              if (item) void onSubmit(item, Number(qty));
            }}
          >
            주문 확정
          </Button>
        </>
      }
    >
      <Input
        id="order-qty"
        label="주문 수량"
        type="number"
        min={1}
        max={item?.stock ?? 999}
        value={qty}
        onChange={(e) => setQty(e.target.value)}
      />
    </BottomSheet>
  );
}
