import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { A2uiActionPayloadSchema } from '@repo/shared-types';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AgentAuthContext } from '../../../shared/domain/agent-auth-context';
import { CurrentAgentAuth } from '../../../shared/infrastructure/security/agent-auth.decorator';
import { AgentJwtGuard } from '../../../shared/infrastructure/security/agent-jwt.guard';
import { PUBSUB_PORT, type PubSubPort } from '../../conversation/domain/pubsub.port';
import { AgentGraphService } from '../application/agent-graph.service';

const AgentStreamBodySchema = z.object({
  message: z.string().trim().min(1),
  thread_id: z.string().trim().min(1).optional(),
  confirmed_tool: z
    .object({
      name: z.string().trim().min(1),
      args: z.record(z.unknown()),
    })
    .optional(),
  a2ui_action: A2uiActionPayloadSchema.optional(),
});

@Controller('agent')
@UseGuards(AgentJwtGuard)
export class AgentStreamController {
  constructor(
    @Inject(AgentGraphService) private readonly graph: AgentGraphService,
    @Inject(PUBSUB_PORT) private readonly pubsub: PubSubPort,
  ) {}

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
        a2uiAction: parsed.data.a2ui_action,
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
