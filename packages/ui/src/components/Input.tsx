import type { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, className = '', id, ...rest }: InputProps) {
  const inputClasses = ['tds-input', error ? 'tds-input--error' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="tds-field">
      {label ? (
        <label className="tds-field__label" htmlFor={id}>
          {label}
        </label>
      ) : null}
      <input id={id} className={inputClasses} {...rest} />
      {error ? <span className="tds-field__error">{error}</span> : null}
      {!error && hint ? <span className="tds-field__hint">{hint}</span> : null}
    </div>
  );
}
