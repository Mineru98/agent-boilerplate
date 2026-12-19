import type { ReactNode } from 'react';

export interface BottomSheetProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  open,
  title,
  description,
  onClose,
  children,
  footer,
}: BottomSheetProps) {
  if (!open) return null;

  return (
    <div
      className="tds-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="tds-sheet">
        <div className="tds-sheet__header">
          <div>
            <h3 className="tds-subtitle">{title}</h3>
            {description ? <p className="tds-caption" style={{ marginTop: 4 }}>{description}</p> : null}
          </div>
          <button
            type="button"
            className="tds-sheet__close"
            onClick={onClose}
            aria-label="닫기"
          >
            ✕
          </button>
        </div>
        <div>{children}</div>
        {footer ? <div className="tds-sheet__footer">{footer}</div> : null}
      </div>
    </div>
  );
}
