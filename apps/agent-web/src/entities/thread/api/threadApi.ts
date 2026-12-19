import type { ChatMessageDto, ChatThreadDto } from '@repo/shared-types';

export const threadApi = {
  async list(agentApi: string, token: string): Promise<ChatThreadDto[]> {
    const res = await fetch(`${agentApi}/agent/threads`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { ok: boolean; data?: ChatThreadDto[] };
    return body.data ?? [];
  },

  async listMessages(
    agentApi: string,
    token: string,
    threadId: string,
  ): Promise<ChatMessageDto[]> {
    const res = await fetch(
      `${agentApi}/agent/threads/${encodeURIComponent(threadId)}/messages`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) return [];
    const body = (await res.json()) as { ok: boolean; data?: ChatMessageDto[] };
    return body.data ?? [];
  },

  async create(agentApi: string, token: string, title = '새 채팅'): Promise<ChatThreadDto | null> {
    const res = await fetch(`${agentApi}/agent/threads`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok: boolean; data?: ChatThreadDto };
    return body.data ?? null;
  },

  async rename(
    agentApi: string,
    token: string,
    threadId: string,
    title: string,
  ): Promise<boolean> {
    const res = await fetch(`${agentApi}/agent/threads/${encodeURIComponent(threadId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title }),
    });
    return res.ok;
  },

  async remove(agentApi: string, token: string, threadId: string): Promise<boolean> {
    const res = await fetch(`${agentApi}/agent/threads/${encodeURIComponent(threadId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.ok;
  },
};
