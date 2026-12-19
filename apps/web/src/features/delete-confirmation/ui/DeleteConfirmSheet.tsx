import { BottomSheet, Button } from '@repo/ui';
import type { DeleteTarget } from '../model/types';

export interface DeleteConfirmSheetProps {
  target: DeleteTarget | null;
  onClose: () => void;
  onConfirm: (target: DeleteTarget) => Promise<void>;
}

export function DeleteConfirmSheet({ target, onClose, onConfirm }: DeleteConfirmSheetProps) {
  const title = target?.kind === 'item' ? '품목을 삭제할까요?' : '주문 내역을 삭제할까요?';
  const description =
    target?.kind === 'item'
      ? `${target.item.name} (${target.item.id})`
      : target?.kind === 'order'
        ? `주문번호 ${target.order.id}`
        : undefined;

  return (
    <BottomSheet
      open={Boolean(target)}
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            취소
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (target) void onConfirm(target);
            }}
          >
            삭제하기
          </Button>
        </>
      }
    >
      <p className="tds-body">삭제한 데이터는 복구할 수 없습니다. 계속 진행하시겠습니까?</p>
    </BottomSheet>
  );
}
