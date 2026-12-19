import type { ChatMessageDto } from '@repo/shared-types';
import type { ChatMessage } from './types';

export function toUiMessage(dto: ChatMessageDto): ChatMessage {
  return {
    id: dto.id,
    role: dto.role,
    content: dto.content,
    blocked: dto.blocked,
    toolBadge: dto.blocked
      ? { label: '삭제 정책 차단', error: true }
      : dto.tool_name
        ? {
            label: dto.tool_ok === false ? `/${dto.tool_name} 오류` : `/${dto.tool_name} 완료`,
            error: dto.tool_ok === false,
          }
        : undefined,
  };
}
