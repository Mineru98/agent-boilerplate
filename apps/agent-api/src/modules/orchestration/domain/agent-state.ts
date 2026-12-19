import { Annotation } from '@langchain/langgraph';
import type {
  A2uiActionPayload,
  AskUserQuestionPayload,
  ChatMessageDto,
  JwtClaims,
  McpToolDescriptor,
} from '@repo/shared-types';
import type { TenantCatalogSnapshot } from '../../llm/domain/llm-provider.port';

export interface ToolExecutionRecord {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  data?: unknown;
  error?: string;
}

export const AgentGraphAnnotation = Annotation.Root({
  runId: Annotation<string>(),
  threadId: Annotation<string>(),
  claims: Annotation<JwtClaims>(),
  rawToken: Annotation<string>(),
  userMessage: Annotation<string>(),
  confirmedTool: Annotation<{ name: string; args: Record<string, unknown> } | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  a2uiAction: Annotation<A2uiActionPayload | null>({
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

export type AgentGraphState = typeof AgentGraphAnnotation.State;
