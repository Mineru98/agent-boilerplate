import type { A2uiActionPayload } from '@repo/shared-types';
import { EmptyState } from '@repo/ui';
import { useEffect, useRef } from 'react';
import { ChatMessageBubble, type ChatMessage } from '@/entities/message';
import { A2uiSurfaceRenderer } from '@/features/a2ui';
import { AskUserCard } from '@/features/ask-user';

export interface ChatMessageListProps {
  authenticated: boolean;
  messages: readonly ChatMessage[];
  streaming: boolean;
  visible: boolean;
  onConfirmAskUser: (
    messageId: string,
    toolName: string,
    args: Record<string, unknown>,
    summary: string,
  ) => void;
  onCancelAskUser: (messageId: string) => void;
  onA2uiAction: (messageId: string, action: A2uiActionPayload) => void;
}

export function ChatMessageList({
  authenticated,
  messages,
  streaming,
  visible,
  onConfirmAskUser,
  onCancelAskUser,
  onA2uiAction,
}: ChatMessageListProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current && visible) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, visible]);

  return (
    <div className="tds-fab-messages" ref={listRef}>
      {!authenticated ? (
        <EmptyState
          icon="!"
          title="로그인이 필요합니다"
          description="회사 계정으로 로그인하면 권한에 맞는 AI 업무 명령과 대화 기록이 자동으로 연결됩니다."
        />
      ) : messages.length === 0 ? (
        <EmptyState
          icon="✦"
          title="무엇을 도와드릴까요?"
          description="자연어로 업무를 질문하거나 입력창에 / 를 입력해 사용 가능한 MCP 도구 목록을 확인해 보세요."
        />
      ) : (
        messages.map((message) => {
          const surfaces = message.a2uiSurfaces ? Object.values(message.a2uiSurfaces) : [];
          return (
            <ChatMessageBubble
              key={message.id}
              message={message}
              streaming={streaming}
              footerSlot={
                surfaces.length > 0 ? (
                  <>
                    {surfaces.map((surface) => (
                      <A2uiSurfaceRenderer
                        key={surface.surfaceId}
                        surface={surface}
                        disabled={streaming}
                        onAction={(action) => onA2uiAction(message.id, action)}
                      />
                    ))}
                  </>
                ) : message.askQuestion ? (
                  <AskUserCard
                    question={message.askQuestion}
                    status={message.askStatus ?? 'pending'}
                    confirmedSummary={message.askSummary}
                    disabled={streaming}
                    onConfirm={(args, summary) =>
                      onConfirmAskUser(message.id, message.askQuestion!.targetTool, args, summary)
                    }
                    onCancel={() => onCancelAskUser(message.id)}
                  />
                ) : null
              }
            />
          );
        })
      )}
    </div>
  );
}
