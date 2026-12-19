import type { ToolBadgeState } from '../model/types';

export function ToolStatusChip({ badge }: { badge: ToolBadgeState }) {
  return (
    <div>
      <span
        className={['tds-fab-tool-chip', badge.error ? 'tds-fab-tool-chip--error' : '']
          .filter(Boolean)
          .join(' ')}
      >
        {badge.label}
      </span>
    </div>
  );
}
