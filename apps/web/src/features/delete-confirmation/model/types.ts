import type { ItemDto, OrderDto } from '@repo/shared-types';

export type DeleteTarget =
  | { kind: 'item'; item: ItemDto }
  | { kind: 'order'; order: OrderDto };
