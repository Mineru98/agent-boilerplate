import type { AskUserQuestionField } from '@repo/shared-types';

export interface AskUserSelectFieldProps {
  field: AskUserQuestionField;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export function AskUserSelectField({
  field,
  value,
  disabled,
  onChange,
}: AskUserSelectFieldProps) {
  const options = field.options ?? [];

  return (
    <div className="tds-ask-options">
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            className={['tds-ask-option', selected ? 'tds-ask-option--selected' : '']
              .filter(Boolean)
              .join(' ')}
            onClick={() => onChange(opt.value)}
          >
            <span className="tds-ask-option__label">{opt.label}</span>
            {opt.description ? (
              <span className="tds-ask-option__desc">{opt.description}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
