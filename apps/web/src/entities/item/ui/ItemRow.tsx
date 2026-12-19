import type { ItemDto } from '@repo/shared-types';
import { Badge, ListRow } from '@repo/ui';
import type { ReactNode } from 'react';
import { isLowStockItem } from '../model/metrics';

export interface ItemRowProps {
  item: ItemDto;
  actions?: ReactNode;
}

export function ItemRow({ item, actions }: ItemRowProps) {
  return (
    <ListRow
      title={
        <span>
          {item.name}{' '}
          <span className="tds-caption" style={{ marginLeft: 4 }}>
            {item.id}
          </span>
        </span>
      }
      subtitle={`${item.price.toLocaleString('ko-KR')}원 · 재고 ${item.stock}개`}
      right={
        <>
          <Badge tone={isLowStockItem(item) ? 'warning' : 'success'}>재고 {item.stock}</Badge>
          {actions}
        </>
      }
    />
  );
}
