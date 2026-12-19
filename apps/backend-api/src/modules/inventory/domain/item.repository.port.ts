import type { CreateItemDto, ItemDto, TenantId, UpdateItemDto } from '@repo/shared-types';

export interface ItemQueryOptions {
  query?: string;
  lowStockOnly?: boolean;
}

export interface ItemRepository {
  listItems(tenantId: TenantId, opts?: ItemQueryOptions): ItemDto[];
  findItemById(tenantId: TenantId, id: string): ItemDto | null;
  createItem(tenantId: TenantId, dto: CreateItemDto): ItemDto;
  updateItem(tenantId: TenantId, id: string, dto: UpdateItemDto): ItemDto | null;
  deleteItem(tenantId: TenantId, id: string): boolean;
}

export const ITEM_REPOSITORY = Symbol('ITEM_REPOSITORY');
