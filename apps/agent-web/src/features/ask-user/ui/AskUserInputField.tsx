import type { AskUserQuestionField } from '@repo/shared-types';

export interface AskUserInputFieldProps {
  field: AskUserQuestionField;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

export function AskUserInputField({
  field,
  value,
  disabled,
  onChange,
}: AskUserInputFieldProps) {
  return (
    <>
      <input
        type={field.type === 'number' ? 'number' : 'text'}
        min={field.type === 'number' ? 0 : undefined}
        className="tds-ask-input"
        placeholder={field.placeholder}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      {field.quickValues && field.quickValues.length > 0 ? (
        <div className="tds-ask-quick-row">
          {field.quickValues.map((quickValue) => (
            <button
              key={quickValue}
              type="button"
              disabled={disabled}
              className={[
                'tds-ask-quick-btn',
                value === quickValue ? 'tds-ask-quick-btn--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onChange(quickValue)}
            >
              {quickValue}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
