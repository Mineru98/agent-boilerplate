import type { ReactNode } from 'react';

export interface SectionCardHeaderProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}

export function SectionCardHeader({ title, subtitle, right }: SectionCardHeaderProps) {
  return (
    <div className="card-head">
      <div>
        <h2 className="tds-subtitle">{title}</h2>
        {subtitle ? (
          <p className="tds-caption" style={{ marginTop: 2 }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {right}
    </div>
  );
}
