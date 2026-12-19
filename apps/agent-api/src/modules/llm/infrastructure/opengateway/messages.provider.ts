import type {
  LlmPlanInput,
  LlmPlanResult,
  LlmProvider,
  LlmStreamInput,
} from '../../domain/llm-provider.port';
import {
  buildSystemPrompt,
  normalizeBaseUrl,
  type OpenGatewayConfig,
  parseArgsSafely,
  toChatMessages,
} from './prompt-builder';

export class OpenGatewayMessagesProvider implements LlmProvider {
  readonly name: string;

  constructor(private readonly config: OpenGatewayConfig) {
    this.name = `opengateway:messages:${config.model}`;
  }

  async plan(input: LlmPlanInput): Promise<LlmPlanResult> {
    const endpoint = `${normalizeBaseUrl(this.config.baseUrl)}/messages`;
    const tools = input.allowedTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.inputSchema,
    }));

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.config.model,
        max_tokens: 768,
        system: buildSystemPrompt({
          tenantId: input.claims.tenant_id,
          role: input.claims.role,
          allowedTools: input.allowedTools,
          catalog: input.catalog,
        }),
        messages: toChatMessages(input.history, input.userMessage),
        tools: tools.length > 0 ? tools : undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenGateway /v1/messages failed (${res.status}): ${await res.text()}`);
    }

    const payload = (await res.json()) as {
      content?: Array<
        | { type: 'tool_use'; name: string; input: Record<string, unknown> }
        | { type: 'text'; text: string }
      >;
    };

    const toolUse = payload.content?.find((b) => b.type === 'tool_use');
    if (toolUse && toolUse.type === 'tool_use') {
      return {
        kind: 'tool_call',
        tool: toolUse.name,
        args: parseArgsSafely(toolUse.input),
      };
    }

    const text =
      payload.content
        ?.filter((b): b is { type: 'text'; text: string } => b.type === 'text')
        .map((b) => b.text)
        .join('')
        .trim() || '응답을 생성하지 못했습니다.';

    return { kind: 'direct_answer', text };
  }

  async *streamResponse(input: LlmStreamInput): AsyncGenerator<string> {
    if (input.directText) {
      yield input.directText;
      return;
    }
    const endpoint = `${normalizeBaseUrl(this.config.baseUrl)}/messages`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.config.model,
        max_tokens: 768,
        system: 'Summarize the ERP tool execution result clearly in Korean Markdown.',
        messages: [
          ...toChatMessages(input.history, input.userMessage),
          {
            role: 'assistant',
            content: `ToolResult: ${JSON.stringify(input.toolExecution)}`,
          },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenGateway /v1/messages answer failed (${res.status}): ${await res.text()}`);
    }
    const payload = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text =
      payload.content
        ?.map((b) => b.text ?? '')
        .join('')
        .trim() || JSON.stringify(input.toolExecution?.data ?? {});
    yield text;
  }
}
