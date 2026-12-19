import { END, START, StateGraph } from '@langchain/langgraph';
import { Inject, Injectable } from '@nestjs/common';
import type { A2uiActionPayload, AgentStreamEvent, JwtClaims } from '@repo/shared-types';
import { A2uiService } from '../../a2ui/application/a2ui.service';
import {
  CHECKPOINT_REPOSITORY,
  type CheckpointRepository,
} from '../../conversation/domain/checkpoint.repository.port';
import { PUBSUB_PORT, type PubSubPort } from '../../conversation/domain/pubsub.port';
import {
  THREAD_REPOSITORY,
  type ThreadRepository,
} from '../../conversation/domain/thread.repository.port';
import { LLM_PROVIDER, type LlmProvider } from '../../llm/domain/llm-provider.port';
import { DynamicMcpService } from '../../mcp/application/dynamic-mcp.service';
import { ERP_PORT, type ErpPort } from '../../mcp/domain/erp.port';
import { AgentGraphAnnotation, type AgentGraphState } from '../domain/agent-state';
import { createGraphNodes, extractGraphErrorMessage } from './graph-nodes';

export interface RunAgentGraphInput {
  runId: string;
  threadId: string;
  claims: JwtClaims;
  rawToken: string;
  message: string;
  confirmedTool?: { name: string; args: Record<string, unknown> };
  a2uiAction?: A2uiActionPayload;
}

@Injectable()
export class AgentGraphService {
  private readonly compiledGraph;

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    @Inject(DynamicMcpService) private readonly mcp: DynamicMcpService,
    @Inject(ERP_PORT) private readonly erp: ErpPort,
    @Inject(THREAD_REPOSITORY) private readonly threads: ThreadRepository,
    @Inject(CHECKPOINT_REPOSITORY) private readonly checkpoints: CheckpointRepository,
    @Inject(PUBSUB_PORT) private readonly pubsub: PubSubPort,
    @Inject(A2uiService) private readonly a2ui: A2uiService,
  ) {
    this.compiledGraph = this.buildGraph();
  }

  private async emit(
    state: Pick<AgentGraphState, 'runId' | 'threadId' | 'claims'>,
    event: AgentStreamEvent,
  ): Promise<void> {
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
    const nodes = createGraphNodes({
      llm: this.llm,
      mcp: this.mcp,
      erp: this.erp,
      threads: this.threads,
      checkpoints: this.checkpoints,
      a2ui: this.a2ui,
      emit: (state, event) => this.emit(state, event),
    });

    return new StateGraph(AgentGraphAnnotation)
      .addNode('load_policy', nodes.loadPolicy)
      .addNode('plan_action', nodes.planAction)
      .addNode('execute_tool', nodes.executeTool)
      .addNode('synthesize_response', nodes.synthesizeResponse)
      .addEdge(START, 'load_policy')
      .addConditionalEdges('load_policy', (state) => {
        if (state.intent === 'tool_call') return 'execute_tool';
        if (state.intent === 'delete_blocked') return 'synthesize_response';
        if (state.directText) return 'synthesize_response';
        return 'plan_action';
      })
      .addConditionalEdges('plan_action', (state) =>
        state.intent === 'tool_call' ? 'execute_tool' : 'synthesize_response',
      )
      .addEdge('execute_tool', 'synthesize_response')
      .addEdge('synthesize_response', END)
      .compile();
  }

  async run(input: RunAgentGraphInput): Promise<string> {
    try {
      const output = await this.compiledGraph.invoke({
        runId: input.runId,
        threadId: input.threadId,
        claims: input.claims,
        rawToken: input.rawToken,
        userMessage: input.message,
        confirmedTool: input.confirmedTool ?? null,
        a2uiAction: input.a2uiAction ?? null,
      });
      return output.finalResponse;
    } catch (err) {
      const message = extractGraphErrorMessage(err);
      await this.emit(
        { runId: input.runId, threadId: input.threadId, claims: input.claims },
        { kind: 'error', runId: input.runId, message },
      );
      throw err;
    }
  }
}
