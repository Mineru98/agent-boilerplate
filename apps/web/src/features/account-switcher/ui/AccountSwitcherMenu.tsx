import type { DemoPreset, JwtClaims } from '@repo/shared-types';
import { useCallback, useState } from 'react';
import { ROLE_LABELS, RoleBadge } from '@/entities/session';
import { useOutsideClick } from '@/shared/lib';
import './account-switcher.css';

export interface AccountSwitcherMenuProps {
  claims: JwtClaims;
  activePreset: DemoPreset | null;
  presets: readonly DemoPreset[];
  onSwitchPreset: (presetId: string) => Promise<void>;
  onLogout: () => void;
}

export function AccountSwitcherMenu({
  claims,
  activePreset,
  presets,
  onSwitchPreset,
  onLogout,
}: AccountSwitcherMenuProps) {
  const [open, setOpen] = useState(false);

  const closeMenu = useCallback(() => setOpen(false), []);
  useOutsideClick(open, '.account-menu-wrap', closeMenu);

  const companyName = activePreset?.company ?? claims.tenant_id;
  const userName = activePreset?.name ?? claims.sub;
  const userTitle = activePreset?.title ?? ROLE_LABELS[claims.role];

  const handleSelectPreset = async (presetId: string) => {
    setOpen(false);
    await onSwitchPreset(presetId);
  };

  return (
    <div className="account-menu-wrap" id="tour-account-menu">
      <button
        type="button"
        className="account-trigger"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="account-avatar">{userName.slice(0, 1)}</span>
        <span className="account-meta">
          <span className="account-meta__name">{userName}</span>
          <span className="account-meta__role">
            {ROLE_LABELS[claims.role]} · {userTitle}
          </span>
        </span>
        <span className="account-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <div className="account-dropdown" role="menu">
          <div className="account-dropdown__section">
            <div className="account-dropdown__label">현재 계정</div>
            <div className="account-dropdown__current">
              <strong>{userName}</strong> ({userTitle})
              <br />
              <span className="tds-caption">
                {activePreset?.email ?? claims.sub} · {companyName}
              </span>
            </div>
          </div>

          <div className="account-dropdown__divider" />

          <div className="account-dropdown__section">
            <div className="account-dropdown__label">다른 계정으로 전환</div>
            <div className="account-switch-list">
              {presets.map((preset) => {
                const isActive = preset.id === activePreset?.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-preset-id={preset.id}
                    className={`account-switch-item ${isActive ? 'is-active' : ''}`}
                    onClick={() => void handleSelectPreset(preset.id)}
                  >
                    <div>
                      <div className="account-switch-item__name">
                        {preset.name} · {preset.company}
                      </div>
                      <div className="account-switch-item__sub">{preset.email}</div>
                    </div>
                    <RoleBadge role={preset.role} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="account-dropdown__divider" />

          <button
            type="button"
            className="account-logout-btn"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
          >
            로그아웃
          </button>
        </div>
      ) : null}
    </div>
  );
}
