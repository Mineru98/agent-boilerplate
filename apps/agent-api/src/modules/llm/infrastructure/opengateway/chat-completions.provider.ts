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

export class OpenGatewayChatCompletionsProvider implements LlmProvider {
  readonly name: string;

  constructor(private readonly config: OpenGatewayConfig) {
    this.name = `opengateway:chat_completions:${config.model}`;
  }

  async plan(input: LlmPlanInput): Promise<LlmPlanResult> {
    const endpoint = `${normalizeBaseUrl(this.config.baseUrl)}/chat/completions`;
    const tools = input.allowedTools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      },
    }));

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          {
            role: 'system',
            content: buildSystemPrompt({
              tenantId: input.claims.tenant_id,
              role: input.claims.role,
              allowedTools: input.allowedTools,
              catalog: input.catalog,
            }),
          },
          ...toChatMessages(input.history, input.userMessage),
        ],
        tools: tools.length > 0 ? tools : undefined,
        tool_choice: tools.length > 0 ? 'auto' : undefined,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenGateway chat/completions failed (${res.status}): ${await res.text()}`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
        };
      }>;
    };

    const message = payload.choices?.[0]?.message;
    const firstCall = message?.tool_calls?.[0]?.function;
    if (firstCall?.name) {
      return {
        kind: 'tool_call',
        tool: firstCall.name,
        args: parseArgsSafely(firstCall.arguments),
      };
    }

    return {
      kind: 'direct_answer',
      text: message?.content?.trim() || '요청을 이해하지 못했습니다. 다시 말씀해 주세요.',
    };
  }

  async *streamResponse(input: LlmStreamInput): AsyncGenerator<string> {
    if (input.directText) {
      yield input.directText;
      return;
    }

    const endpoint = `${normalizeBaseUrl(this.config.baseUrl)}/chat/completions`;
    const toolSummary = input.toolExecution
      ? JSON.stringify(input.toolExecution)
      : 'no tool executed';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.config.model,
        stream: true,
        messages: [
          {
            role: 'system',
            content:
              'Summarize the ERP tool execution result clearly in polite Korean using clean Markdown (headings, bullet lists, or tables).',
          },
          ...toChatMessages(input.history, input.userMessage),
          { role: 'assistant', content: `Tool result: ${toolSummary}` },
        ],
      }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`OpenGateway stream failed (${res.status}): ${await res.text()}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          const parsed = JSON.parse(data) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            yield content;
          }
        } catch {
          // Ignore malformed keep-alive chunk
        }
      }
    }
  }
}
