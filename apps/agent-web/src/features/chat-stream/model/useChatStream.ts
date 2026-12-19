import type { A2uiActionPayload } from '@repo/shared-types';
import { type Dispatch, type SetStateAction, useCallback, useState } from 'react';
import { isMutatingTool } from '@/entities/mcp-tool';
import type { ChatMessage } from '@/entities/message';
import { readSseEventStream } from '../lib/sseParser';
import { applyStreamEventToMessage } from './streamReducer';

export interface RunStreamOptions {
  displayUserText: string;
  confirmedTool?: { name: string; args: Record<string, unknown> };
  a2uiAction?: A2uiActionPayload;
}

export interface UseChatStreamParams {
  agentApi: string;
  token: string | null;
  activeThreadId: string | null;
  setActiveThreadId: (threadId: string | null) => void;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  onThreadUpdated: (token: string) => Promise<void>;
  onSwitchToChat: () => void;
}

export function useChatStream({
  agentApi,
  token,
  activeThreadId,
  setActiveThreadId,
  setMessages,
  onThreadUpdated,
  onSwitchToChat,
}: UseChatStreamParams) {
  const [streaming, setStreaming] = useState(false);

  const runStreamRequest = useCallback(
    async (opts: RunStreamOptions) => {
      if (!token || streaming) return;

      onSwitchToChat();
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: opts.displayUserText,
      };
      const assistantId = `a-${Date.now() + 1}`;
      const assistantMsg: ChatMessage = { id: assistantId, role: 'assistant', content: '' };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setStreaming(true);

      let mutatedErp = false;
      let resolvedThreadId = activeThreadId;

      try {
        const res = await fetch(`${agentApi}/agent/stream`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: opts.displayUserText,
            thread_id: activeThreadId ?? undefined,
            confirmed_tool: opts.confirmedTool,
            a2ui_action: opts.a2uiAction,
          }),
        });

        if (!res.ok || !res.body) {
          const errBody = await res.text();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: `요청에 실패했습니다 (${res.status}): ${errBody}` }
                : m,
            ),
          );
          return;
        }

        for await (const event of readSseEventStream(res.body)) {
          if (event.kind === 'meta' || event.kind === 'done') {
            resolvedThreadId = event.threadId;
            setActiveThreadId(event.threadId);
          }
          if (event.kind === 'tool_result' && event.ok && isMutatingTool(event.tool)) {
            mutatedErp = true;
          }
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? applyStreamEventToMessage(m, event) : m)),
          );
        }

        if (resolvedThreadId) {
          await onThreadUpdated(token);
        }
        if (mutatedErp) {
          window.dispatchEvent(new CustomEvent('erp:data-changed'));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '네트워크 오류가 발생했습니다.';
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: msg } : m)),
        );
      } finally {
        setStreaming(false);
      }
    },
    [
      agentApi,
      token,
      streaming,
      activeThreadId,
      setActiveThreadId,
      setMessages,
      onThreadUpdated,
      onSwitchToChat,
    ],
  );

  const confirmAskUser = useCallback(
    async (
      messageId: string,
      toolName: string,
      args: Record<string, unknown>,
      summaryText: string,
    ) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, askStatus: 'confirmed', askSummary: summaryText } : m,
        ),
      );
      await runStreamRequest({
        displayUserText: summaryText,
        confirmedTool: { name: toolName, args },
      });
    },
    [runStreamRequest, setMessages],
  );

  const cancelAskUser = useCallback(
    (messageId: string) => {
      setMessages((prev) => [
        ...prev.map((m) => (m.id === messageId ? { ...m, askStatus: 'cancelled' as const } : m)),
        {
          id: `a-cancel-${Date.now()}`,
          role: 'assistant',
          content: '요청을 취소했습니다. 아무 작업도 실행되지 않았습니다.',
        },
      ]);
    },
    [setMessages],
  );

  const dispatchA2uiAction = useCallback(
    async (messageId: string, action: A2uiActionPayload) => {
      if (action.actionName === 'cancel_surface') {
        setMessages((prev) => [
          ...prev.map((m) => {
            if (m.id !== messageId || !m.a2uiSurfaces?.[action.surfaceId]) return m;
            return {
              ...m,
              a2uiSurfaces: {
                ...m.a2uiSurfaces,
                [action.surfaceId]: {
                  ...m.a2uiSurfaces[action.surfaceId]!,
                  status: 'cancelled' as const,
                },
              },
            };
          }),
          {
            id: `a-cancel-${Date.now()}`,
            role: 'assistant',
            content: '요청을 취소했습니다. 아무 작업도 실행되지 않았습니다.',
          },
        ]);
        return;
      }

      const displayText =
        action.summaryText ||
        (typeof action.context?.message === 'string' && action.context.message) ||
        (action.targetTool ? `/${action.targetTool} 실행 확정` : '작업 실행 확정');

      if (action.actionName === 'submit_tool') {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== messageId || !m.a2uiSurfaces?.[action.surfaceId]) return m;
            return {
              ...m,
              a2uiSurfaces: {
                ...m.a2uiSurfaces,
                [action.surfaceId]: {
                  ...m.a2uiSurfaces[action.surfaceId]!,
                  status: 'confirmed' as const,
                  resolvedSummary: displayText,
                },
              },
            };
          }),
        );
      }

      await runStreamRequest({
        displayUserText: displayText,
        a2uiAction: action,
      });
    },
    [runStreamRequest, setMessages],
  );

  return {
    streaming,
    runStreamRequest,
    confirmAskUser,
    cancelAskUser,
    dispatchA2uiAction,
  };
}
