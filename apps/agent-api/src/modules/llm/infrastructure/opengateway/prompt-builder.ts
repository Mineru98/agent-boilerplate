import {
  DELETE_DENIED_MESSAGE,
  type ChatMessageDto,
  type McpToolDescriptor,
} from '@repo/shared-types';
import type { TenantCatalogSnapshot } from '../../domain/llm-provider.port';

export interface OpenGatewayConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export function formatCatalogForPrompt(catalog: TenantCatalogSnapshot): string {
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

export function buildSystemPrompt(input: {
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

export function toChatMessages(history: readonly ChatMessageDto[], userMessage: string) {
  const recent = history.slice(-10).map((m) => ({
    role: m.role,
    content: m.content,
  }));
  return [...recent, { role: 'user' as const, content: userMessage }];
}

export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

export function parseArgsSafely(raw: unknown): Record<string, unknown> {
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
