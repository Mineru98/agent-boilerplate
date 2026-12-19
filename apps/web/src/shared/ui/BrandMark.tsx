export interface BrandMarkProps {
  size?: 'sm' | 'md';
}

export function BrandMark({ size = 'md' }: BrandMarkProps) {
  const className = size === 'sm' ? 'brand-mark brand-mark--sm' : 'brand-mark';
  return (
    <div className={className} aria-hidden="true">
      F
    </div>
  );
}
