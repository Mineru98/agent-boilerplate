import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { ApiResponse, ChatMessageDto, ChatThreadDto } from '@repo/shared-types';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AgentAuthContext, CurrentAgentAuth } from '../auth/agent-auth.decorator';
import { AgentJwtGuard } from '../auth/jwt-auth.guard';
import { PUBSUB_ADAPTER, type PubSubAdapter } from '../state/pubsub.adapter';
import { SqliteCheckpointRepo } from '../state/sqlite-checkpoint.repo';
import { AgentGraphService } from './agent.graph';

const AgentStreamBodySchema = z.object({
  message: z.string().trim().min(1),
  thread_id: z.string().trim().min(1).optional(),
  confirmed_tool: z
    .object({
      name: z.string().trim().min(1),
      args: z.record(z.unknown()),
    })
    .optional(),
});

const CreateThreadBodySchema = z.object({
  title: z.string().trim().max(80).optional(),
});

const RenameThreadBodySchema = z.object({
  title: z.string().trim().min(1).max(80),
});

@Controller('agent')
@UseGuards(AgentJwtGuard)
export class AgentController {
  constructor(
    @Inject(AgentGraphService) private readonly graph: AgentGraphService,
    @Inject(PUBSUB_ADAPTER) private readonly pubsub: PubSubAdapter,
    @Inject(SqliteCheckpointRepo) private readonly checkpoints: SqliteCheckpointRepo,
  ) {}

  @Get('threads')
  listThreads(@CurrentAgentAuth() auth: AgentAuthContext): ApiResponse<ChatThreadDto[]> {
    const threads = this.checkpoints.listThreads(auth.claims.tenant_id, auth.claims.sub);
    return { ok: true, data: threads };
  }

  @Post('threads')
  createThread(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Body() body: unknown,
  ): ApiResponse<ChatThreadDto> {
    const parsed = CreateThreadBodySchema.safeParse(body ?? {});
    const title = parsed.success ? parsed.data.title : undefined;
    const thread = this.checkpoints.createThread(auth.claims.tenant_id, auth.claims.sub, title);
    return { ok: true, data: thread };
  }

  @Get('threads/:threadId/messages')
  listThreadMessages(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Param('threadId') threadId: string,
  ): ApiResponse<ChatMessageDto[]> {
    const messages = this.checkpoints.listMessages(
      auth.claims.tenant_id,
      auth.claims.sub,
      threadId,
    );
    return { ok: true, data: messages };
  }

  @Patch('threads/:threadId')
  renameThread(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Param('threadId') threadId: string,
    @Body() body: unknown,
  ): ApiResponse<ChatThreadDto> {
    const parsed = RenameThreadBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'INVALID_REQUEST',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }
    const updated = this.checkpoints.renameThread(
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
    return { ok: true, data: updated };
  }

  @Delete('threads/:threadId')
  deleteThread(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Param('threadId') threadId: string,
  ): ApiResponse<{ deleted: true; id: string }> {
    const deleted = this.checkpoints.deleteThread(
      auth.claims.tenant_id,
      auth.claims.sub,
      threadId,
    );
    if (!deleted) {
      throw new NotFoundException({
        code: 'THREAD_NOT_FOUND',
        message: `채팅 기록(${threadId})을 찾을 수 없습니다.`,
      });
    }
    return { ok: true, data: { deleted: true, id: threadId } };
  }

  @Post('stream')
  @HttpCode(HttpStatus.OK)
  async stream(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Body() body: unknown,
    @Res() res: Response,
  ): Promise<void> {
    const parsed = AgentStreamBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'INVALID_REQUEST',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }

    const runId = randomUUID();
    const threadId = parsed.data.thread_id || `thr-${randomUUID().slice(0, 10)}`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const channel = `run:${runId}`;
    let closed = false;

    const unsubscribe = await this.pubsub.subscribe(channel, (event) => {
      if (closed) return;
      res.write(`event: ${event.kind}\ndata: ${JSON.stringify(event)}\n\n`);
    });

    res.on('close', () => {
      closed = true;
      void unsubscribe();
    });

    try {
      await this.graph.run({
        runId,
        threadId,
        claims: auth.claims,
        rawToken: auth.rawToken,
        message: parsed.data.message,
        confirmedTool: parsed.data.confirmed_tool,
      });
    } catch {
      // Error event has already been streamed via pubsub.
    } finally {
      await unsubscribe();
      if (!closed) {
        res.end();
      }
    }
  }
}
