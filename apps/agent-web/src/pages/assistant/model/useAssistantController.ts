import type { JwtClaims, McpToolDescriptor } from '@repo/shared-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAllowedTools } from '@/entities/mcp-tool';
import type { ChatMessage } from '@/entities/message';
import { fetchCurrentClaims, useAuthTokenBridge } from '@/entities/session';
import { useChatStream } from '@/features/chat-stream';
import { useThreads } from '@/features/thread-management';
import type { WidgetConfig } from '@/shared/config';

export function useAssistantController(config: WidgetConfig) {
  const token = useAuthTokenBridge();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'chat' | 'history'>('chat');
  const [claims, setClaims] = useState<JwtClaims | null>(null);
  const [tools, setTools] = useState<McpToolDescriptor[]>([]);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const threadState = useThreads({
    agentApi: config.agentApi,
    token,
    setMessages,
  });

  const handleThreadUpdated = useCallback(
    async (activeToken: string) => {
      await threadState.refreshThreads(activeToken);
    },
    [threadState.refreshThreads],
  );

  const switchToChat = useCallback(() => setView('chat'), []);

  const stream = useChatStream({
    agentApi: config.agentApi,
    token,
    activeThreadId: threadState.activeThreadId,
    setActiveThreadId: threadState.setActiveThreadId,
    setMessages,
    onThreadUpdated: handleThreadUpdated,
    onSwitchToChat: switchToChat,
  });

  const { refreshThreads, loadThreadMessages, resetThreads, setActiveThreadId } = threadState;

  useEffect(() => {
    void (async () => {
      if (!token) {
        setClaims(null);
        setTools([]);
        resetThreads();
        return;
      }

      try {
        const [nextClaims, nextTools, threadList] = await Promise.all([
          fetchCurrentClaims(config.authEndpoint, token),
          fetchAllowedTools(config.agentApi, token),
          refreshThreads(token),
        ]);

        setClaims(nextClaims);
        setTools(nextTools);

        if (threadList[0]) {
          setActiveThreadId(threadList[0].id);
          await loadThreadMessages(token, threadList[0].id);
        } else {
          setActiveThreadId(null);
          setMessages([]);
        }
      } catch {
        setTools([]);
      }
    })();
  }, [
    token,
    config.authEndpoint,
    config.agentApi,
    refreshThreads,
    loadThreadMessages,
    resetThreads,
    setActiveThreadId,
  ]);

  const startNewChat = async () => {
    if (!token || stream.streaming) return;
    await threadState.createNewThread();
    setView('chat');
    setInput('');
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const selectThread = async (threadId: string) => {
    if (!token || stream.streaming) return;
    setView('chat');
    await threadState.selectThread(threadId);
  };

  const deleteThread = async (threadId: string) => {
    if (!token || stream.streaming) return;
    await threadState.deleteThread(threadId);
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !token || stream.streaming) return;
    setInput('');
    await stream.runStreamRequest({ displayUserText: text });
  };

  return {
    token,
    open,
    setOpen,
    view,
    setView,
    claims,
    tools,
    input,
    setInput,
    inputRef,
    messages,
    streaming: stream.streaming,
    threadState,
    startNewChat,
    selectThread,
    deleteThread,
    sendMessage,
    confirmAskUser: stream.confirmAskUser,
    cancelAskUser: stream.cancelAskUser,
    dispatchA2uiAction: stream.dispatchA2uiAction,
  };
}
