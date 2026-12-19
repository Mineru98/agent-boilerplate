import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon = 'i', title, description, action }: EmptyStateProps) {
  return (
    <div className="tds-empty">
      <div className="tds-empty__icon" aria-hidden="true">
        {icon}
      </div>
      <h4 className="tds-empty__title">{title}</h4>
      <p className="tds-empty__desc">{description}</p>
      {action ? <div style={{ marginTop: 6 }}>{action}</div> : null}
    </div>
  );
}
