export interface FilterPillOption<T extends string> {
  value: T;
  label: string;
}

export interface FilterPillGroupProps<T extends string> {
  options: readonly FilterPillOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function FilterPillGroup<T extends string>({
  options,
  value,
  onChange,
}: FilterPillGroupProps<T>) {
  return (
    <div className="filter-pills">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`filter-pill ${value === option.value ? 'is-active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
