import type { ChatThreadDto } from '@repo/shared-types';
import { Button } from '@repo/ui';
import { formatShortTime } from '@/shared/lib';

export interface ThreadListItemProps {
  thread: ChatThreadDto;
  isActive: boolean;
  isRenaming: boolean;
  renameDraft: string;
  onRenameDraftChange: (value: string) => void;
  onSelect: () => void;
  onStartRename: () => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onDelete: () => void;
}

export function ThreadListItem({
  thread,
  isActive,
  isRenaming,
  renameDraft,
  onRenameDraftChange,
  onSelect,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onDelete,
}: ThreadListItemProps) {
  return (
    <div
      className={['tds-fab-thread', isActive ? 'tds-fab-thread--active' : '']
        .filter(Boolean)
        .join(' ')}
    >
      {isRenaming ? (
        <div className="tds-fab-thread__rename">
          <input
            type="text"
            className="tds-fab-history__search"
            value={renameDraft}
            onChange={(e) => onRenameDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onCommitRename();
              if (e.key === 'Escape') onCancelRename();
            }}
          />
          <Button size="sm" onClick={onCommitRename}>
            저장
          </Button>
        </div>
      ) : (
        <button type="button" className="tds-fab-thread__main" onClick={onSelect}>
          <span className="tds-fab-thread__title">{thread.title}</span>
          <span className="tds-fab-thread__preview">
            {thread.last_message || '대화 내용이 아직 없습니다.'}
          </span>
        </button>
      )}

      <div className="tds-fab-thread__footer">
        <span className="tds-caption">
          {thread.message_count}개 메시지 · {formatShortTime(thread.updated_at)}
        </span>
        <div className="tds-fab-thread__actions">
          <button type="button" className="tds-fab-thread__action" onClick={onStartRename}>
            이름 변경
          </button>
          <button
            type="button"
            className="tds-fab-thread__action tds-fab-thread__action--danger"
            onClick={onDelete}
          >
            삭제
          </button>
        </div>
      </div>
    </div>
  );
}
