import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { HttpException, Inject, Injectable } from '@nestjs/common';
import {
  DELETE_DENIED_MESSAGE,
  type AgentStreamEvent,
  type AskUserQuestionPayload,
  type ChatMessageDto,
  type JwtClaims,
  type McpToolDescriptor,
} from '@repo/shared-types';
import {
  LLM_PROVIDER,
  type LlmProvider,
  type TenantCatalogSnapshot,
} from '../llm/llm-provider.interface';
import { DynamicMcpService } from '../mcp/dynamic-mcp.service';
import { ERP_PORT, type ErpPort } from '../mcp/erp-client.adapter';
import { PUBSUB_ADAPTER, type PubSubAdapter } from '../state/pubsub.adapter';
import { SqliteCheckpointRepo } from '../state/sqlite-checkpoint.repo';
import { isDeleteIntent } from './delete-intent';

interface ToolExecutionRecord {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  data?: unknown;
  error?: string;
}

const AgentGraphAnnotation = Annotation.Root({
  runId: Annotation<string>(),
  threadId: Annotation<string>(),
  claims: Annotation<JwtClaims>(),
  rawToken: Annotation<string>(),
  userMessage: Annotation<string>(),
  confirmedTool: Annotation<{ name: string; args: Record<string, unknown> } | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  history: Annotation<ChatMessageDto[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),
  catalog: Annotation<TenantCatalogSnapshot>({
    reducer: (_prev, next) => next,
    default: () => ({ items: [], orders: [] }),
  }),
  allowedTools: Annotation<McpToolDescriptor[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),
  intent: Annotation<'delete_blocked' | 'tool_call' | 'ask_user' | 'direct_answer'>({
    reducer: (_prev, next) => next,
    default: () => 'direct_answer',
  }),
  plannedTool: Annotation<{ name: string; args: Record<string, unknown> } | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  askQuestion: Annotation<AskUserQuestionPayload | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  toolExecution: Annotation<ToolExecutionRecord | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  directText: Annotation<string | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  finalResponse: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => '',
  }),
});

type AgentGraphState = typeof AgentGraphAnnotation.State;

@Injectable()
export class AgentGraphService {
  private readonly compiledGraph;

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    @Inject(DynamicMcpService) private readonly mcp: DynamicMcpService,
    @Inject(ERP_PORT) private readonly erp: ErpPort,
    @Inject(SqliteCheckpointRepo) private readonly checkpoints: SqliteCheckpointRepo,
    @Inject(PUBSUB_ADAPTER) private readonly pubsub: PubSubAdapter,
  ) {
    this.compiledGraph = this.buildGraph();
  }

  private async emit(
    state: Pick<AgentGraphState, 'runId' | 'threadId' | 'claims'>,
    event: AgentStreamEvent,
  ) {
    this.checkpoints.appendEvent({
      runId: state.runId,
      threadId: state.threadId,
      tenantId: state.claims.tenant_id,
      sub: state.claims.sub,
      eventKind: event.kind,
      payload: event,
    });
    await this.pubsub.publish(`run:${state.runId}`, event);
  }

  private buildGraph() {
    const graph = new StateGraph(AgentGraphAnnotation)
      .addNode('load_policy', async (state) => {
        const allowedTools = this.mcp.listAllowedTools(state.claims);
        const history = this.checkpoints.listMessages(
          state.claims.tenant_id,
          state.claims.sub,
          state.threadId,
          12,
        );

        let catalog: TenantCatalogSnapshot = { items: [], orders: [] };
        try {
          const [items, orders] = await Promise.all([
            this.erp.listItems(state.rawToken),
            this.erp.listOrders(state.rawToken),
          ]);
          catalog = { items, orders };
        } catch {
          catalog = { items: [], orders: [] };
        }

        this.checkpoints.appendMessage(state.claims.tenant_id, state.claims.sub, {
          threadId: state.threadId,
          role: 'user',
          content: state.userMessage,
        });

        await this.emit(state, {
          kind: 'meta',
          runId: state.runId,
          threadId: state.threadId,
          tenantId: state.claims.tenant_id,
          role: state.claims.role,
          allowedTools: allowedTools.map((t) => t.name),
          provider: this.llm.name,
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
      })
      .addNode('plan_action', async (state) => {
        const plan = await this.llm.plan({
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
      })
      .addNode('execute_tool', async (state) => {
        const call = state.plannedTool;
        if (!call) {
          return { toolExecution: null };
        }

        await this.emit(state, {
          kind: 'tool_start',
          runId: state.runId,
          tool: call.name,
          args: call.args,
        });

        try {
          const result = await this.mcp.callTool(
            state.claims,
            state.rawToken,
            call.name,
            call.args,
          );
          const execution: ToolExecutionRecord = {
            tool: call.name,
            args: call.args,
            ok: true,
            data: result.data,
          };
          await this.emit(state, {
            kind: 'tool_result',
            runId: state.runId,
            tool: call.name,
            ok: true,
            data: result.data,
          });
          return { toolExecution: execution };
        } catch (err) {
          const errorMessage = extractErrorMessage(err);
          const execution: ToolExecutionRecord = {
            tool: call.name,
            args: call.args,
            ok: false,
            error: errorMessage,
          };
          await this.emit(state, {
            kind: 'tool_result',
            runId: state.runId,
            tool: call.name,
            ok: false,
            error: errorMessage,
          });
          return { toolExecution: execution };
        }
      })
      .addNode('synthesize_response', async (state) => {
        let finalText = '';
        for await (const chunk of this.llm.streamResponse({
          claims: state.claims,
          userMessage: state.userMessage,
          history: state.history,
          toolExecution: state.toolExecution ?? undefined,
          directText: state.directText ?? undefined,
        })) {
          finalText += chunk;
          await this.emit(state, {
            kind: 'token',
            runId: state.runId,
            content: chunk,
          });
        }

        if (state.intent === 'ask_user' && state.askQuestion) {
          await this.emit(state, {
            kind: 'ask_user',
            runId: state.runId,
            threadId: state.threadId,
            question: state.askQuestion,
          });
        }

        this.checkpoints.appendMessage(state.claims.tenant_id, state.claims.sub, {
          threadId: state.threadId,
          role: 'assistant',
          content: finalText,
          toolName: state.toolExecution?.tool,
          toolOk: state.toolExecution?.ok,
          blocked: state.intent === 'delete_blocked',
        });

        this.checkpoints.saveCheckpoint(state.claims.tenant_id, state.threadId, state.runId, {
          lastMessage: state.userMessage,
          lastIntent: state.intent,
          lastTool: state.toolExecution?.tool ?? null,
          finalResponse: finalText,
        });

        await this.emit(state, {
          kind: 'done',
          runId: state.runId,
          threadId: state.threadId,
          finalResponse: finalText,
          blocked: state.intent === 'delete_blocked',
          awaitingUser: state.intent === 'ask_user',
        });

        return { finalResponse: finalText };
      })
      .addEdge(START, 'load_policy')
      .addConditionalEdges('load_policy', (state) => {
        if (state.intent === 'tool_call') return 'execute_tool';
        if (state.intent === 'delete_blocked') return 'synthesize_response';
        return 'plan_action';
      })
      .addConditionalEdges('plan_action', (state) =>
        state.intent === 'tool_call' ? 'execute_tool' : 'synthesize_response',
      )
      .addEdge('execute_tool', 'synthesize_response')
      .addEdge('synthesize_response', END);

    return graph.compile();
  }

  async run(input: {
    runId: string;
    threadId: string;
    claims: JwtClaims;
    rawToken: string;
    message: string;
    confirmedTool?: { name: string; args: Record<string, unknown> };
  }): Promise<string> {
    try {
      const output = await this.compiledGraph.invoke({
        runId: input.runId,
        threadId: input.threadId,
        claims: input.claims,
        rawToken: input.rawToken,
        userMessage: input.message,
        confirmedTool: input.confirmedTool ?? null,
      });
      return output.finalResponse;
    } catch (err) {
      const message = extractErrorMessage(err);
      await this.emit(
        { runId: input.runId, threadId: input.threadId, claims: input.claims },
        { kind: 'error', runId: input.runId, message },
      );
      throw err;
    }
  }
}

function extractErrorMessage(err: unknown): string {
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
