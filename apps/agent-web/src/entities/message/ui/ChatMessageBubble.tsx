import type { ReactNode } from 'react';
import { MarkdownMessage } from '@/shared/ui';
import type { ChatMessage } from '../model/types';
import { ToolStatusChip } from './ToolStatusChip';

export interface ChatMessageBubbleProps {
  message: ChatMessage;
  streaming: boolean;
  footerSlot?: ReactNode;
}

export function ChatMessageBubble({ message, streaming, footerSlot }: ChatMessageBubbleProps) {
  return (
    <div
      className={[
        'tds-fab-msg',
        message.role === 'user' ? 'tds-fab-msg--user' : 'tds-fab-msg--assistant',
        message.blocked ? 'tds-fab-msg--blocked' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {message.toolBadge ? <ToolStatusChip badge={message.toolBadge} /> : null}

      {message.role === 'assistant' ? (
        message.content ? (
          <MarkdownMessage content={message.content} />
        ) : (
          <div>{streaming ? '응답을 생성하고 있어요...' : ''}</div>
        )
      ) : (
        <div>{message.content}</div>
      )}

      {footerSlot}
    </div>
  );
}
