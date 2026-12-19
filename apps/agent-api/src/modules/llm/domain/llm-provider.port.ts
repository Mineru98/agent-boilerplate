import type {
  AskUserQuestionPayload,
  ChatMessageDto,
  ItemDto,
  JwtClaims,
  McpToolDescriptor,
  OrderDto,
} from '@repo/shared-types';

export type LlmProtocol = 'chat_completions' | 'responses' | 'messages';

export interface TenantCatalogSnapshot {
  items: readonly ItemDto[];
  orders: readonly OrderDto[];
}

export interface LlmPlanInput {
  claims: JwtClaims;
  userMessage: string;
  allowedTools: readonly McpToolDescriptor[];
  history: readonly ChatMessageDto[];
  catalog: TenantCatalogSnapshot;
}

export type LlmPlanResult =
  | {
      kind: 'tool_call';
      tool: string;
      args: Record<string, unknown>;
    }
  | {
      kind: 'ask_user';
      question: AskUserQuestionPayload;
      leadText: string;
    }
  | {
      kind: 'direct_answer';
      text: string;
    };

export interface LlmStreamInput {
  claims: JwtClaims;
  userMessage: string;
  history: readonly ChatMessageDto[];
  toolExecution?: {
    tool: string;
    args: Record<string, unknown>;
    ok: boolean;
    data?: unknown;
    error?: string;
  };
  directText?: string;
}

export interface LlmProvider {
  readonly name: string;
  plan(input: LlmPlanInput): Promise<LlmPlanResult>;
  streamResponse(input: LlmStreamInput): AsyncGenerator<string>;
}

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');
