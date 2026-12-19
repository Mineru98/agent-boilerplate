import type { DemoPreset } from '@repo/shared-types';
import { RoleBadge } from '@/entities/session';

export interface QuickAccountGridProps {
  presets: readonly DemoPreset[];
  onSelectPreset: (presetId: string) => void;
}

export function QuickAccountGrid({ presets, onSelectPreset }: QuickAccountGridProps) {
  return (
    <div className="auth-quick-accounts">
      {presets.map((preset) => (
        <button
          key={preset.id}
          type="button"
          data-preset-id={preset.id}
          className="auth-quick-btn"
          onClick={() => onSelectPreset(preset.id)}
        >
          <div className="auth-quick-btn__top">
            <span>{preset.name}</span>
            <RoleBadge role={preset.role} />
          </div>
          <div className="auth-quick-btn__company">{preset.company}</div>
          <div className="auth-quick-btn__email">{preset.email}</div>
        </button>
      ))}
    </div>
  );
}
