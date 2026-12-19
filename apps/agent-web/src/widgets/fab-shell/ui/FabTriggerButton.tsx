import type { JwtClaims } from '@repo/shared-types';
import { Badge } from '@repo/ui';

export interface FabTriggerButtonProps {
  open: boolean;
  claims: JwtClaims | null;
  toolsCount: number;
  onToggle: () => void;
}

export function FabTriggerButton({
  open,
  claims,
  toolsCount,
  onToggle,
}: FabTriggerButtonProps) {
  return (
    <button type="button" className="tds-fab-trigger" aria-expanded={open} onClick={onToggle}>
      <span>{open ? '어시스턴트 닫기' : 'AI 어시스턴트'}</span>
      {claims ? <Badge tone="neutral">{`${claims.role} · ${toolsCount}`}</Badge> : null}
    </button>
  );
}
