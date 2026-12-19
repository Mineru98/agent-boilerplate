import type { ItemDto } from '@repo/shared-types';

export function buildInventoryCsvContent(items: readonly ItemDto[]): string {
  const header = '품목코드,품목명,재고,단가';
  const rows = items.map(
    (item) => `${item.id},"${item.name.replaceAll('"', '""')}",${item.stock},${item.price}`,
  );
  return `\uFEFF${header}\n${rows.join('\n')}`;
}

export function downloadInventoryCsv(items: readonly ItemDto[], tenantId?: string): void {
  const csv = buildInventoryCsvContent(items);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `inventory-${tenantId ?? 'export'}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
