import { BottomSheet, Button, Input } from '@repo/ui';
import { useState } from 'react';
import type { CreateItemPayload } from '@/entities/item';

export interface CreateItemSheetProps {
  open: boolean;
  companyName: string;
  onClose: () => void;
  onSubmit: (payload: CreateItemPayload) => Promise<void>;
}

export function CreateItemSheet({ open, companyName, onClose, onSubmit }: CreateItemSheetProps) {
  const [name, setName] = useState('');
  const [stock, setStock] = useState('15');
  const [price, setPrice] = useState('65000');

  const handleConfirm = async () => {
    await onSubmit({
      name,
      stock: Number(stock),
      price: Number(price),
    });
    setName('');
  };

  return (
    <BottomSheet
      open={open}
      title="새 품목 등록"
      description={`${companyName} 재고 목록에 품목을 추가합니다.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={!name.trim()}>
            품목 등록
          </Button>
        </>
      }
    >
      <div className="erp-form-stack">
        <Input
          id="item-name"
          label="품목명"
          value={name}
          placeholder="예: NFC 결제 리더기"
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          id="item-stock"
          label="초기 재고"
          type="number"
          min={0}
          value={stock}
          onChange={(e) => setStock(e.target.value)}
        />
        <Input
          id="item-price"
          label="단가 (원)"
          type="number"
          min={0}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </div>
    </BottomSheet>
  );
}
