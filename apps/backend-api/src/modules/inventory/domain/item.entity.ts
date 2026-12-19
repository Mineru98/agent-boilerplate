import { BadRequestException } from '@nestjs/common';
import type { ItemDto, TenantId, UpdateItemDto } from '@repo/shared-types';
import { randomUUID } from 'node:crypto';

export const LOW_STOCK_THRESHOLD = 10;

export function generateItemId(tenantId: TenantId, customId?: string): string {
  const trimmed = customId?.trim();
  if (trimmed) return trimmed;
  const prefix = tenantId === 'tenant-a' ? 'ITEM-A' : 'ITEM-B';
  return `${prefix}${randomUUID().slice(0, 6).toUpperCase()}`;
}

export function applyItemUpdate(existing: ItemDto, dto: UpdateItemDto): {
  name: string;
  stock: number;
  price: number;
} {
  const nextName = dto.name ?? existing.name;
  const nextStock =
    dto.stock !== undefined
      ? dto.stock
      : dto.delta !== undefined
        ? existing.stock + dto.delta
        : existing.stock;

  if (nextStock < 0) {
    throw new BadRequestException({
      code: 'INVALID_STOCK',
      message: `재고는 0 미만이 될 수 없습니다. 현재 재고는 ${existing.stock}개입니다.`,
    });
  }

  return {
    name: nextName,
    stock: nextStock,
    price: dto.price ?? existing.price,
  };
}
