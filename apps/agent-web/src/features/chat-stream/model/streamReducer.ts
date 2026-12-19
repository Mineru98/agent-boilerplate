import type { AgentStreamEvent } from '@repo/shared-types';
import type { ChatMessage } from '@/entities/message';
import { applyA2uiMessageToMap } from '@/features/a2ui';

export function applyStreamEventToMessage(
  message: ChatMessage,
  event: AgentStreamEvent,
): ChatMessage {
  switch (event.kind) {
    case 'ask_user':
      return { ...message, askQuestion: event.question, askStatus: 'pending' };
    case 'a2ui':
      return {
        ...message,
        a2uiSurfaces: applyA2uiMessageToMap(message.a2uiSurfaces, event.message),
      };
    case 'tool_start':
      return { ...message, toolBadge: { label: `/${event.tool} 실행 중...` } };
    case 'tool_result':
      return {
        ...message,
        toolBadge: {
          label: event.ok ? `/${event.tool} 완료` : `/${event.tool} 차단됨`,
          error: !event.ok,
        },
      };
    case 'token':
      return { ...message, content: message.content + event.content };
    case 'done':
      return {
        ...message,
        content: message.content || event.finalResponse,
        blocked: event.blocked,
        toolBadge: event.blocked ? { label: '삭제 정책 차단', error: true } : message.toolBadge,
      };
    case 'error':
      return { ...message, content: `오류: ${event.message}` };
    default:
      return message;
  }
}
