import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ChatMessageDto, ChatThreadDto } from '@repo/shared-types';
import { z } from 'zod';
import type { AgentAuthContext } from '../../../shared/domain/agent-auth-context';
import { THREAD_REPOSITORY, type ThreadRepository } from '../domain/thread.repository.port';

const CreateThreadBodySchema = z.object({
  title: z.string().trim().max(80).optional(),
});

const RenameThreadBodySchema = z.object({
  title: z.string().trim().min(1).max(80),
});

@Injectable()
export class ConversationService {
  constructor(@Inject(THREAD_REPOSITORY) private readonly threads: ThreadRepository) {}

  listThreads(auth: AgentAuthContext): ChatThreadDto[] {
    return this.threads.listThreads(auth.claims.tenant_id, auth.claims.sub);
  }

  createThread(auth: AgentAuthContext, body: unknown): ChatThreadDto {
    const parsed = CreateThreadBodySchema.safeParse(body ?? {});
    const title = parsed.success ? parsed.data.title : undefined;
    return this.threads.createThread(auth.claims.tenant_id, auth.claims.sub, title);
  }

  listMessages(auth: AgentAuthContext, threadId: string): ChatMessageDto[] {
    return this.threads.listMessages(auth.claims.tenant_id, auth.claims.sub, threadId);
  }

  renameThread(auth: AgentAuthContext, threadId: string, body: unknown): ChatThreadDto {
    const parsed = RenameThreadBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'INVALID_REQUEST',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }

    const updated = this.threads.renameThread(
      auth.claims.tenant_id,
      auth.claims.sub,
      threadId,
      parsed.data.title,
    );
    if (!updated) {
      throw new NotFoundException({
        code: 'THREAD_NOT_FOUND',
        message: `채팅 기록(${threadId})을 찾을 수 없습니다.`,
      });
    }
    return updated;
  }

  deleteThread(auth: AgentAuthContext, threadId: string): { deleted: true; id: string } {
    const deleted = this.threads.deleteThread(auth.claims.tenant_id, auth.claims.sub, threadId);
    if (!deleted) {
      throw new NotFoundException({
        code: 'THREAD_NOT_FOUND',
        message: `채팅 기록(${threadId})을 찾을 수 없습니다.`,
      });
    }
    return { deleted: true, id: threadId };
  }
}
