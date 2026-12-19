import { HttpException } from '@nestjs/common';
import { DELETE_DENIED_MESSAGE, type AgentStreamEvent } from '@repo/shared-types';
import type { CheckpointRepository } from '../../conversation/domain/checkpoint.repository.port';
import type { ThreadRepository } from '../../conversation/domain/thread.repository.port';
import type { LlmProvider, TenantCatalogSnapshot } from '../../llm/domain/llm-provider.port';
import type { DynamicMcpService } from '../../mcp/application/dynamic-mcp.service';
import type { ErpPort } from '../../mcp/domain/erp.port';
import type { AgentGraphState, ToolExecutionRecord } from '../domain/agent-state';
import { isDeleteIntent } from '../domain/delete-intent.policy';

export interface GraphNodeDeps {
  llm: LlmProvider;
  mcp: DynamicMcpService;
  erp: ErpPort;
  threads: ThreadRepository;
  checkpoints: CheckpointRepository;
  emit: (
    state: Pick<AgentGraphState, 'runId' | 'threadId' | 'claims'>,
    event: AgentStreamEvent,
  ) => Promise<void>;
}

export function extractGraphErrorMessage(err: unknown): string {
  if (err instanceof HttpException) {
    const res = err.getResponse();
    if (typeof res === 'object' && res !== null && 'message' in res) {
      return String((res as { message: unknown }).message);
    }
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return '에이전트 처리 중 알 수 없는 오류가 발생했습니다.';
}

export function createGraphNodes(deps: GraphNodeDeps) {
  return {
    async loadPolicy(state: AgentGraphState) {
      const allowedTools = deps.mcp.listAllowedTools(state.claims);
      const history = deps.threads.listMessages(
        state.claims.tenant_id,
        state.claims.sub,
        state.threadId,
        12,
      );

      let catalog: TenantCatalogSnapshot = { items: [], orders: [] };
      try {
        const [items, orders] = await Promise.all([
          deps.erp.listItems(state.rawToken),
          deps.erp.listOrders(state.rawToken),
        ]);
        catalog = { items, orders };
      } catch {
        catalog = { items: [], orders: [] };
      }

      deps.threads.appendMessage(state.claims.tenant_id, state.claims.sub, {
        threadId: state.threadId,
        role: 'user',
        content: state.userMessage,
      });

      await deps.emit(state, {
        kind: 'meta',
        runId: state.runId,
        threadId: state.threadId,
        tenantId: state.claims.tenant_id,
        role: state.claims.role,
        allowedTools: allowedTools.map((t) => t.name),
        provider: deps.llm.name,
      });

      if (state.confirmedTool) {
        return {
          allowedTools,
          history,
          catalog,
          intent: 'tool_call' as const,
          plannedTool: state.confirmedTool,
        };
      }

      if (isDeleteIntent(state.userMessage)) {
        return {
          allowedTools,
          history,
          catalog,
          intent: 'delete_blocked' as const,
          directText: DELETE_DENIED_MESSAGE,
        };
      }

      return { allowedTools, history, catalog };
    },

    async planAction(state: AgentGraphState) {
      const plan = await deps.llm.plan({
        claims: state.claims,
        userMessage: state.userMessage,
        allowedTools: state.allowedTools,
        history: state.history,
        catalog: state.catalog,
      });

      if (plan.kind === 'tool_call') {
        return {
          intent: 'tool_call' as const,
          plannedTool: { name: plan.tool, args: plan.args },
        };
      }

      if (plan.kind === 'ask_user') {
        return {
          intent: 'ask_user' as const,
          askQuestion: plan.question,
          directText: plan.leadText,
        };
      }

      return {
        intent: 'direct_answer' as const,
        directText: plan.text,
      };
    },

    async executeTool(state: AgentGraphState) {
      const call = state.plannedTool;
      if (!call) {
        return { toolExecution: null };
      }

      await deps.emit(state, {
        kind: 'tool_start',
        runId: state.runId,
        tool: call.name,
        args: call.args,
      });

      try {
        const result = await deps.mcp.callTool(state.claims, state.rawToken, call.name, call.args);
        const execution: ToolExecutionRecord = {
          tool: call.name,
          args: call.args,
          ok: true,
          data: result.data,
        };
        await deps.emit(state, {
          kind: 'tool_result',
          runId: state.runId,
          tool: call.name,
          ok: true,
          data: result.data,
        });
        return { toolExecution: execution };
      } catch (err) {
        const errorMessage = extractGraphErrorMessage(err);
        const execution: ToolExecutionRecord = {
          tool: call.name,
          args: call.args,
          ok: false,
          error: errorMessage,
        };
        await deps.emit(state, {
          kind: 'tool_result',
          runId: state.runId,
          tool: call.name,
          ok: false,
          error: errorMessage,
        });
        return { toolExecution: execution };
      }
    },

    async synthesizeResponse(state: AgentGraphState) {
      let finalText = '';
      for await (const chunk of deps.llm.streamResponse({
        claims: state.claims,
        userMessage: state.userMessage,
        history: state.history,
        toolExecution: state.toolExecution ?? undefined,
        directText: state.directText ?? undefined,
      })) {
        finalText += chunk;
        await deps.emit(state, {
          kind: 'token',
          runId: state.runId,
          content: chunk,
        });
      }

      if (state.intent === 'ask_user' && state.askQuestion) {
        await deps.emit(state, {
          kind: 'ask_user',
          runId: state.runId,
          threadId: state.threadId,
          question: state.askQuestion,
        });
      }

      deps.threads.appendMessage(state.claims.tenant_id, state.claims.sub, {
        threadId: state.threadId,
        role: 'assistant',
        content: finalText,
        toolName: state.toolExecution?.tool,
        toolOk: state.toolExecution?.ok,
        blocked: state.intent === 'delete_blocked',
      });

      deps.checkpoints.saveCheckpoint(state.claims.tenant_id, state.threadId, state.runId, {
        lastMessage: state.userMessage,
        lastIntent: state.intent,
        lastTool: state.toolExecution?.tool ?? null,
        finalResponse: finalText,
      });

      await deps.emit(state, {
        kind: 'done',
        runId: state.runId,
        threadId: state.threadId,
        finalResponse: finalText,
        blocked: state.intent === 'delete_blocked',
        awaitingUser: state.intent === 'ask_user',
      });

      return { finalResponse: finalText };
    },
  };
}
