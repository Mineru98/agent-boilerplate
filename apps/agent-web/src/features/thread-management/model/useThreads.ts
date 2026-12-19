import type { ChatThreadDto } from '@repo/shared-types';
import { type Dispatch, type SetStateAction, useCallback, useMemo, useState } from 'react';
import { type ChatMessage, toUiMessage } from '@/entities/message';
import { threadApi } from '@/entities/thread';

export interface UseThreadsParams {
  agentApi: string;
  token: string | null;
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
}

export function useThreads({ agentApi, token, setMessages }: UseThreadsParams) {
  const [threads, setThreads] = useState<ChatThreadDto[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [historyQuery, setHistoryQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const refreshThreads = useCallback(
    async (activeToken: string): Promise<ChatThreadDto[]> => {
      const list = await threadApi.list(agentApi, activeToken);
      setThreads(list);
      return list;
    },
    [agentApi],
  );

  const loadThreadMessages = useCallback(
    async (activeToken: string, threadId: string) => {
      const list = await threadApi.listMessages(agentApi, activeToken, threadId);
      setMessages(list.map(toUiMessage));
    },
    [agentApi, setMessages],
  );

  const resetThreads = useCallback(() => {
    setThreads([]);
    setActiveThreadId(null);
    setMessages([]);
  }, [setMessages]);

  const createNewThread = useCallback(async () => {
    if (!token) return;
    try {
      const created = await threadApi.create(agentApi, token);
      if (created) {
        setThreads((prev) => [created, ...prev]);
        setActiveThreadId(created.id);
      } else {
        setActiveThreadId(null);
      }
    } catch {
      setActiveThreadId(null);
    }
    setMessages([]);
  }, [agentApi, token, setMessages]);

  const selectThread = useCallback(
    async (threadId: string) => {
      if (!token) return;
      setActiveThreadId(threadId);
      await loadThreadMessages(token, threadId);
    },
    [token, loadThreadMessages],
  );

  const startRename = useCallback((thread: ChatThreadDto) => {
    setRenamingId(thread.id);
    setRenameDraft(thread.title);
  }, []);

  const cancelRename = useCallback(() => {
    setRenamingId(null);
  }, []);

  const commitRename = useCallback(
    async (threadId: string) => {
      const nextTitle = renameDraft.trim();
      if (!token || !nextTitle) {
        setRenamingId(null);
        return;
      }
      const ok = await threadApi.rename(agentApi, token, threadId, nextTitle);
      if (ok) {
        setThreads((prev) =>
          prev.map((t) => (t.id === threadId ? { ...t, title: nextTitle } : t)),
        );
      }
      setRenamingId(null);
    },
    [agentApi, token, renameDraft],
  );

  const deleteThread = useCallback(
    async (threadId: string) => {
      if (!token) return;
      const ok = await threadApi.remove(agentApi, token, threadId);
      if (!ok) return;

      const remaining = threads.filter((t) => t.id !== threadId);
      setThreads(remaining);
      if (activeThreadId === threadId) {
        if (remaining[0]) {
          setActiveThreadId(remaining[0].id);
          await loadThreadMessages(token, remaining[0].id);
        } else {
          setActiveThreadId(null);
          setMessages([]);
        }
      }
    },
    [agentApi, token, threads, activeThreadId, loadThreadMessages, setMessages],
  );

  const filteredThreads = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    if (!query) return threads;
    return threads.filter(
      (thread) =>
        thread.title.toLowerCase().includes(query) ||
        thread.last_message.toLowerCase().includes(query),
    );
  }, [threads, historyQuery]);

  return {
    threads,
    filteredThreads,
    activeThreadId,
    setActiveThreadId,
    historyQuery,
    setHistoryQuery,
    renamingId,
    renameDraft,
    setRenameDraft,
    refreshThreads,
    loadThreadMessages,
    resetThreads,
    createNewThread,
    selectThread,
    startRename,
    cancelRename,
    commitRename,
    deleteThread,
  };
}
