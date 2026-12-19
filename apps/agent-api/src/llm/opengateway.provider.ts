import {
  DELETE_DENIED_MESSAGE,
  type ChatMessageDto,
  type McpToolDescriptor,
} from '@repo/shared-types';
import type {
  LlmPlanInput,
  LlmPlanResult,
  LlmProvider,
  LlmStreamInput,
  TenantCatalogSnapshot,
} from './llm-provider.interface';

export interface OpenGatewayConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

function formatCatalogForPrompt(catalog: TenantCatalogSnapshot): string {
  const itemLines =
    catalog.items.length > 0
      ? catalog.items
          .slice(0, 20)
          .map((i) => `  - ${i.id}: ${i.name} (stock=${i.stock}, price=${i.price})`)
          .join('\n')
      : '  - (none)';
  const orderLines =
    catalog.orders.length > 0
      ? catalog.orders
          .slice(0, 10)
          .map((o) => `  - ${o.id}: item=${o.item_id}, qty=${o.qty}, status=${o.status}`)
          .join('\n')
      : '  - (none)';
  return `Tenant items:\n${itemLines}\nRecent orders:\n${orderLines}`;
}

function buildSystemPrompt(input: {
  tenantId: string;
  role: string;
  allowedTools: readonly McpToolDescriptor[];
  catalog: TenantCatalogSnapshot;
}): string {
  const toolNames = input.allowedTools.map((t) => t.name).join(', ') || 'none';
  return [
    'You are a friendly Korean Mini ERP AI assistant.',
    `Active context: tenant_id=${input.tenantId}, role=${input.role}, allowed_tools=[${toolNames}].`,
    'Rule 1 (No premature mutation): If the user is asking HOW to perform an action or WHAT information is needed, answer clearly in Markdown and DO NOT call any mutating tool.',
    'Rule 2 (Clarify missing params): Never invent or guess missing item_id, qty, stock, price, or order_id for write tools. Ask the user concisely in Korean for the missing fields first.',
    'Rule 3 (General questions): If the user asks about available MCP tools or asks a general question outside MCP tools, answer helpfully in Korean Markdown without forcing a tool call.',
    `Rule 4 (Strict delete policy): NEVER delete items or orders. If asked to delete anything, reply verbatim with: "${DELETE_DENIED_MESSAGE}"`,
    'Format all responses cleanly in Korean Markdown (headings, tables, bold, inline code).',
    formatCatalogForPrompt(input.catalog),
  ].join('\n');
}

function toChatMessages(history: readonly ChatMessageDto[], userMessage: string) {
  const recent = history.slice(-10).map((m) => ({
    role: m.role,
    content: m.content,
  }));
  return [...recent, { role: 'user' as const, content: userMessage }];
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

function parseArgsSafely(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'object' && raw !== null) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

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
