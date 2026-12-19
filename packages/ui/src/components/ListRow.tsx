import type { ReactNode } from 'react';

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  className?: string;
}

export function ListRow({ title, subtitle, right, onClick, className = '' }: ListRowProps) {
  const classes = ['tds-list-row', onClick ? 'tds-list-row--clickable' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className="tds-list-row__main">
        <div className="tds-list-row__title">{title}</div>
        {subtitle ? <div className="tds-list-row__subtitle">{subtitle}</div> : null}
      </div>
      {right ? <div className="tds-list-row__right">{right}</div> : null}
    </div>
  );
}
