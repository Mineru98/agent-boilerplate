import type { A2uiSurfaceState, ChatMessageDto, ChatThreadDto, TenantId } from '@repo/shared-types';

export interface AppendMessageInput {
  threadId: string;
  role: 'user' | 'assistant';
  content: string;
  toolName?: string;
  toolOk?: boolean;
  blocked?: boolean;
  a2uiSurfaces?: A2uiSurfaceState[];
}

export interface ThreadRepository {
  listThreads(tenantId: TenantId, sub: string): ChatThreadDto[];
  createThread(tenantId: TenantId, sub: string, title?: string): ChatThreadDto;
  ensureThread(tenantId: TenantId, sub: string, threadId: string, titleHint: string): ChatThreadDto;
  renameThread(
    tenantId: TenantId,
    sub: string,
    threadId: string,
    title: string,
  ): ChatThreadDto | null;
  deleteThread(tenantId: TenantId, sub: string, threadId: string): boolean;
  listMessages(tenantId: TenantId, sub: string, threadId: string, limit?: number): ChatMessageDto[];
  appendMessage(tenantId: TenantId, sub: string, input: AppendMessageInput): ChatMessageDto;
}

export const THREAD_REPOSITORY = Symbol('THREAD_REPOSITORY');
