import type { DemoPreset, JwtClaims } from '@repo/shared-types';
import { Button } from '@repo/ui';
import { RoleBadge } from '@/entities/session';
import { AccountSwitcherMenu } from '@/features/account-switcher';
import { BrandMark } from '@/shared/ui';
import './topbar.css';

export interface TopbarProps {
  claims: JwtClaims;
  activePreset: DemoPreset | null;
  presets: readonly DemoPreset[];
  onOpenTour: () => void;
  onSwitchPreset: (presetId: string) => Promise<void>;
  onLogout: () => void;
}

export function Topbar({
  claims,
  activePreset,
  presets,
  onOpenTour,
  onSwitchPreset,
  onLogout,
}: TopbarProps) {
  const companyName = activePreset?.company ?? claims.tenant_id;

  return (
    <header className="topbar">
      <div className="topbar__inner">
        <div className="topbar__left">
          <div className="brand-lockup">
            <BrandMark size="sm" />
            <span className="brand-lockup__name">FlowERP</span>
          </div>
          <span className="topbar__sep" aria-hidden="true" />
          <div className="workspace-pill">
            <span>{companyName}</span>
            <RoleBadge role={claims.role} />
          </div>
        </div>

        <div className="topbar__right">
          <Button size="sm" variant="ghost" onClick={onOpenTour}>
            가이드 투어
          </Button>
          <AccountSwitcherMenu
            claims={claims}
            activePreset={activePreset}
            presets={presets}
            onSwitchPreset={onSwitchPreset}
            onLogout={onLogout}
          />
        </div>
      </div>
    </header>
  );
}
