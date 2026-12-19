import type { A2uiSurfaceState, ChatMessageDto } from '@repo/shared-types';
import type { ChatMessage } from './types';

function toSurfaceMap(
  list: readonly A2uiSurfaceState[] | undefined,
): Record<string, A2uiSurfaceState> | undefined {
  if (!list || list.length === 0) return undefined;
  const map: Record<string, A2uiSurfaceState> = {};
  for (const surface of list) {
    map[surface.surfaceId] = surface;
  }
  return map;
}

export function toUiMessage(dto: ChatMessageDto): ChatMessage {
  return {
    id: dto.id,
    role: dto.role,
    content: dto.content,
    blocked: dto.blocked,
    a2uiSurfaces: toSurfaceMap(dto.a2ui_surfaces),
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
