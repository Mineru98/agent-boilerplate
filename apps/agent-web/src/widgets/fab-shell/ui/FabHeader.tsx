import type { JwtClaims } from '@repo/shared-types';
import { Badge } from '@repo/ui';

export interface FabHeaderProps {
  claims: JwtClaims | null;
  authenticated: boolean;
  view: 'chat' | 'history';
  threadCount: number;
  streaming: boolean;
  onToggleHistory: () => void;
  onNewChat: () => void;
  onClose: () => void;
}

export function FabHeader({
  claims,
  authenticated,
  view,
  threadCount,
  streaming,
  onToggleHistory,
  onNewChat,
  onClose,
}: FabHeaderProps) {
  return (
    <header className="tds-fab-header">
      <div>
        <h2 className="tds-subtitle">AI 어시스턴트</h2>
        <div className="tds-fab-header__meta">
          {claims ? (
            <>
              <Badge tone="blue">{claims.tenant_id}</Badge>
              <Badge tone={claims.role === 'admin' ? 'success' : 'neutral'}>{claims.role}</Badge>
            </>
          ) : (
            <Badge tone="warning">로그인 필요</Badge>
          )}
        </div>
      </div>

      <div className="tds-fab-header__actions">
        {authenticated ? (
          <>
            <button
              type="button"
              className={['tds-fab-icon-btn', view === 'history' ? 'tds-fab-icon-btn--active' : '']
                .filter(Boolean)
                .join(' ')}
              onClick={onToggleHistory}
            >
              기록 ({threadCount})
            </button>
            <button
              type="button"
              className="tds-fab-icon-btn"
              onClick={onNewChat}
              disabled={streaming}
            >
              + 새 채팅
            </button>
          </>
        ) : null}
        <button type="button" className="tds-fab-close" aria-label="챗봇 닫기" onClick={onClose}>
          ✕
        </button>
      </div>
    </header>
  );
}
