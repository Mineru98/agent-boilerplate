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

export class OpenGatewayResponsesProvider implements LlmProvider {
  readonly name: string;

  constructor(private readonly config: OpenGatewayConfig) {
    this.name = `opengateway:responses:${config.model}`;
  }

  async plan(input: LlmPlanInput): Promise<LlmPlanResult> {
    const endpoint = `${normalizeBaseUrl(this.config.baseUrl)}/responses`;
    const tools = input.allowedTools.map((tool) => ({
      type: 'function',
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
    }));

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        instructions: buildSystemPrompt({
          tenantId: input.claims.tenant_id,
          role: input.claims.role,
          allowedTools: input.allowedTools,
          catalog: input.catalog,
        }),
        input: toChatMessages(input.history, input.userMessage),
        tools: tools.length > 0 ? tools : undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenGateway /v1/responses failed (${res.status}): ${await res.text()}`);
    }

    const payload = (await res.json()) as {
      output_text?: string;
      output?: Array<{
        type?: string;
        name?: string;
        arguments?: string;
        content?: Array<{ text?: string }>;
      }>;
    };

    const fnCall = payload.output?.find((item) => item.type === 'function_call');
    if (fnCall?.name) {
      return {
        kind: 'tool_call',
        tool: fnCall.name,
        args: parseArgsSafely(fnCall.arguments),
      };
    }

    const fallbackText =
      payload.output_text ||
      payload.output
        ?.flatMap((item) => item.content ?? [])
        .map((c) => c.text ?? '')
        .join('')
        .trim();

    return {
      kind: 'direct_answer',
      text: fallbackText || '응답을 생성하지 못했습니다.',
    };
  }

  async *streamResponse(input: LlmStreamInput): AsyncGenerator<string> {
    if (input.directText) {
      yield input.directText;
      return;
    }
    const endpoint = `${normalizeBaseUrl(this.config.baseUrl)}/responses`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        instructions: 'Summarize the ERP tool execution result clearly in Korean Markdown.',
        input: `User: ${input.userMessage}\nToolResult: ${JSON.stringify(input.toolExecution)}`,
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenGateway /v1/responses answer failed (${res.status}): ${await res.text()}`);
    }
    const payload = (await res.json()) as {
      output_text?: string;
      output?: Array<{ content?: Array<{ text?: string }> }>;
    };
    const text =
      payload.output_text ||
      payload.output
        ?.flatMap((item) => item.content ?? [])
        .map((c) => c.text ?? '')
        .join('')
        .trim();
    yield text || JSON.stringify(input.toolExecution?.data ?? {});
  }
}
