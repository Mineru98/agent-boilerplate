import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { ApiResponse, McpToolCallResult, McpToolDescriptor } from '@repo/shared-types';
import { z } from 'zod';
import type { AgentAuthContext } from '../../../shared/domain/agent-auth-context';
import { CurrentAgentAuth } from '../../../shared/infrastructure/security/agent-auth.decorator';
import { AgentJwtGuard } from '../../../shared/infrastructure/security/agent-jwt.guard';
import { DynamicMcpService } from '../application/dynamic-mcp.service';

const McpCallBodySchema = z.object({
  name: z.string().trim().min(1),
  arguments: z.record(z.unknown()).optional(),
});

const McpRpcBodySchema = z.object({
  jsonrpc: z.literal('2.0').default('2.0'),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.enum(['tools/list', 'tools/call']),
  params: z.record(z.unknown()).optional(),
});

@Controller('mcp')
@UseGuards(AgentJwtGuard)
export class McpController {
  constructor(@Inject(DynamicMcpService) private readonly mcp: DynamicMcpService) {}

  @Get('tools')
  listTools(@CurrentAgentAuth() auth: AgentAuthContext): ApiResponse<{
    tenant_id: string;
    role: string;
    actor_type: string;
    tools: McpToolDescriptor[];
  }> {
    const tools = this.mcp.listAllowedTools(auth.claims);
    return {
      ok: true,
      data: {
        tenant_id: auth.claims.tenant_id,
        role: auth.claims.role,
        actor_type: auth.claims.actor_type,
        tools,
      },
    };
  }

  @Post('call')
  @HttpCode(HttpStatus.OK)
  async callTool(
    @CurrentAgentAuth() auth: AgentAuthContext,
    @Body() body: unknown,
  ): Promise<ApiResponse<McpToolCallResult>> {
    const parsed = McpCallBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'INVALID_REQUEST',
        message: parsed.error.issues.map((i) => i.message).join(', '),
      });
    }

    const result = await this.mcp.callTool(
      auth.claims,
      auth.rawToken,
      parsed.data.name,
      parsed.data.arguments ?? {},
    );
    return { ok: true, data: result };
  }

  @Post('rpc')
  @HttpCode(HttpStatus.OK)
  async handleRpc(@CurrentAgentAuth() auth: AgentAuthContext, @Body() body: unknown) {
    const parsed = McpRpcBodySchema.safeParse(body);
    if (!parsed.success) {
      return {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid JSON-RPC request' },
      };
    }

    const { id = null, method, params = {} } = parsed.data;

    if (method === 'tools/list') {
      const tools = this.mcp.listAllowedTools(auth.claims);
      return {
        jsonrpc: '2.0',
        id,
        result: { tools },
      };
    }

    const name = typeof params.name === 'string' ? params.name : '';
    const args =
      typeof params.arguments === 'object' && params.arguments !== null
        ? (params.arguments as Record<string, unknown>)
        : {};

    try {
      const result = await this.mcp.callTool(auth.claims, auth.rawToken, name, args);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result.data) }],
          isError: false,
        },
      };
    } catch (err) {
      if (err instanceof HttpException) {
        const res = err.getResponse() as { code?: string; message?: string };
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: err.getStatus() === 403 ? -32003 : -32000,
            message: res.message || err.message,
            data: { code: res.code, httpStatus: err.getStatus() },
          },
        };
      }
      throw err;
    }
  }
}
