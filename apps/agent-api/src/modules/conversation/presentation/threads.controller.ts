import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { ApiResponse, ChatMessageDto, ChatThreadDto } from '@repo/shared-types';
import type { AgentAuthContext } from '../../../shared/domain/agent-auth-context';
import { CurrentAgentAuth } from '../../../shared/infrastructure/security/agent-auth.decorator';
import { AgentJwtGuard } from '../../../shared/infrastructure/security/agent-jwt.guard';
import { ConversationService } from '../application/conversation.service';

@Controller('agent/threads')
@UseGuards(AgentJwtGuard)
export class ThreadsController {
  constructor(@Inject(ConversationService) private readonly conversations: ConversationService) {}

  @Get()
  listThreads(@CurrentAgentAuth() auth: AgentAuthContext): ApiResponse<ChatThreadDto[]> {
    return { ok: true, data: this.conversations.listThreads(auth) };
  }

  @Post()
  createThread(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Body() body: unknown,
  ): ApiResponse<ChatThreadDto> {
    return { ok: true, data: this.conversations.createThread(auth, body) };
  }

  @Get(':threadId/messages')
  listThreadMessages(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Param('threadId') threadId: string,
  ): ApiResponse<ChatMessageDto[]> {
    return { ok: true, data: this.conversations.listMessages(auth, threadId) };
  }

  @Patch(':threadId')
  renameThread(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Param('threadId') threadId: string,
    @Body() body: unknown,
  ): ApiResponse<ChatThreadDto> {
    return { ok: true, data: this.conversations.renameThread(auth, threadId, body) };
  }

  @Delete(':threadId')
  deleteThread(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Param('threadId') threadId: string,
  ): ApiResponse<{ deleted: true; id: string }> {
    return { ok: true, data: this.conversations.deleteThread(auth, threadId) };
  }
}
