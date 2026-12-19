import type { ItemDto } from '@repo/shared-types';
import { BottomSheet, Button, Input } from '@repo/ui';
import { useEffect, useState } from 'react';

export interface EditStockSheetProps {
  item: ItemDto | null;
  onClose: () => void;
  onSubmit: (item: ItemDto, nextStock: number) => Promise<void>;
}

export function EditStockSheet({ item, onClose, onSubmit }: EditStockSheetProps) {
  const [stock, setStock] = useState('0');

  useEffect(() => {
    if (item) {
      setStock(String(item.stock));
    }
  }, [item]);

  return (
    <BottomSheet
      open={Boolean(item)}
      title="재고 수량 수정"
      description={item ? `${item.name} (${item.id})` : undefined}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button
            onClick={() => {
              if (item) void onSubmit(item, Number(stock));
            }}
          >
            저장하기
          </Button>
        </>
      }
    >
      <Input
        id="edit-stock"
        label="변경할 재고 수량"
        type="number"
        min={0}
        value={stock}
        onChange={(e) => setStock(e.target.value)}
      />
    </BottomSheet>
  );
}
