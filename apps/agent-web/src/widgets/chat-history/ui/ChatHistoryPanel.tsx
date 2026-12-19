import type { ChatThreadDto } from '@repo/shared-types';
import { Button, EmptyState } from '@repo/ui';
import { ThreadListItem } from '@/entities/thread';

export interface ChatHistoryPanelProps {
  threads: readonly ChatThreadDto[];
  activeThreadId: string | null;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  renamingId: string | null;
  renameDraft: string;
  onRenameDraftChange: (value: string) => void;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  onStartRename: (thread: ChatThreadDto) => void;
  onCommitRename: (threadId: string) => void;
  onCancelRename: () => void;
  onDeleteThread: (threadId: string) => void;
}

export function ChatHistoryPanel({
  threads,
  activeThreadId,
  searchQuery,
  onSearchChange,
  renamingId,
  renameDraft,
  onRenameDraftChange,
  onNewChat,
  onSelectThread,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onDeleteThread,
}: ChatHistoryPanelProps) {
  return (
    <div className="tds-fab-history" data-testid="fab-history-panel">
      <div className="tds-fab-history__top">
        <input
          type="search"
          className="tds-fab-history__search"
          placeholder="채팅 기록 검색"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        <Button size="sm" onClick={onNewChat}>
          + 새 채팅
        </Button>
      </div>

      {threads.length === 0 ? (
        <EmptyState
          icon="0"
          title="저장된 채팅 기록이 없습니다"
          description="새 채팅을 시작하면 대화 맥락과 실행 내역이 계정별로 자동 저장됩니다."
        />
      ) : (
        threads.map((thread) => (
          <ThreadListItem
            key={thread.id}
            thread={thread}
            isActive={thread.id === activeThreadId}
            isRenaming={renamingId === thread.id}
            renameDraft={renameDraft}
            onRenameDraftChange={onRenameDraftChange}
            onSelect={() => onSelectThread(thread.id)}
            onStartRename={() => onStartRename(thread)}
            onCommitRename={() => onCommitRename(thread.id)}
            onCancelRename={onCancelRename}
            onDelete={() => onDeleteThread(thread.id)}
          />
        ))
      )}
    </div>
  );
}
