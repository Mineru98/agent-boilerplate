import type { ItemDto } from '@repo/shared-types';
import { Button } from '@repo/ui';
import { downloadInventoryCsv } from '../lib/exportInventoryCsv';

export interface ExportCsvButtonProps {
  items: readonly ItemDto[];
  tenantId?: string;
  onExported?: () => void;
}

export function ExportCsvButton({ items, tenantId, onExported }: ExportCsvButtonProps) {
  const handleExport = () => {
    downloadInventoryCsv(items, tenantId);
    onExported?.();
  };

  return (
    <Button size="sm" variant="ghost" onClick={handleExport}>
      CSV 내보내기
    </Button>
  );
}
