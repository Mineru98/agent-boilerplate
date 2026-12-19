export interface KpiCardProps {
  label: string;
  value: string;
  subText: string;
  warning?: boolean;
}

export function KpiCard({ label, value, subText, warning = false }: KpiCardProps) {
  return (
    <div className="kpi-card">
      <span className="kpi-card__label">{label}</span>
      <span className={`kpi-card__value ${warning ? 'kpi-card__value--warn' : ''}`}>{value}</span>
      <span className="kpi-card__sub">{subText}</span>
    </div>
  );
}
