import { z } from 'zod';
import type { A2uiMessage, A2uiSurfaceState } from './a2ui.js';
import type { Role, TenantId } from './auth.js';
import type { AllowedMcpToolName } from './mcp.js';

export const ORDER_STATUSES = ['confirmed', 'pending', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const OrderStatusSchema = z.enum(ORDER_STATUSES);

export interface ItemDto {
  id: string;
  tenant_id: TenantId;
  name: string;
  stock: number;
  price: number;
  updated_at: string;
}

export const CreateItemSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(120),
  stock: z.number().int().min(0),
  price: z.number().int().min(0),
});
export type CreateItemDto = z.infer<typeof CreateItemSchema>;

export const UpdateItemSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    stock: z.number().int().min(0).optional(),
    delta: z.number().int().optional(),
    price: z.number().int().min(0).optional(),
  })
  .refine(
    (val) =>
      val.name !== undefined ||
      val.stock !== undefined ||
      val.delta !== undefined ||
      val.price !== undefined,
    {
      message: 'At least one field (name, stock, delta, price) must be provided',
    },
  );
export type UpdateItemDto = z.infer<typeof UpdateItemSchema>;

export interface OrderDto {
  id: string;
  tenant_id: TenantId;
  item_id: string;
  item_name?: string;
  qty: number;
  status: OrderStatus;
  created_by: string;
  created_at: string;
}

export const CreateOrderSchema = z.object({
  item_id: z.string().trim().min(1),
  qty: z.number().int().min(1),
});
export type CreateOrderDto = z.infer<typeof CreateOrderSchema>;

export const UpdateOrderStatusSchema = z.object({
  status: OrderStatusSchema,
});
export type UpdateOrderStatusDto = z.infer<typeof UpdateOrderStatusSchema>;

export interface InventorySummaryDto {
  tenant_id: TenantId;
  item_count: number;
  total_stock: number;
  total_asset_value: number;
  low_stock_threshold: number;
  low_stock_items: ItemDto[];
  order_counts: {
    total: number;
    confirmed: number;
    pending: number;
    cancelled: number;
  };
}

export interface ChatThreadDto {
  id: string;
  tenant_id: TenantId;
  sub: string;
  title: string;
  last_message: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface AskUserQuestionOption {
  value: string;
  label: string;
  description?: string;
}

export interface AskUserQuestionField {
  id: string;
  label: string;
  type: 'select' | 'number' | 'text';
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
  options?: AskUserQuestionOption[];
  quickValues?: string[];
}

export interface AskUserQuestionPayload {
  questionId: string;
  targetTool: AllowedMcpToolName;
  title: string;
  description: string;
  fields: AskUserQuestionField[];
  prefilledArgs: Record<string, unknown>;
  confirmLabel: string;
}

export interface ChatMessageDto {
  id: string;
  thread_id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_name?: string;
  tool_ok?: boolean;
  blocked?: boolean;
  a2ui_surfaces?: A2uiSurfaceState[];
  created_at: string;
}

export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export type AgentStreamEvent =
  | {
      kind: 'meta';
      runId: string;
      threadId: string;
      tenantId: TenantId;
      role: Role;
      allowedTools: string[];
      provider: string;
    }
  | {
      kind: 'ask_user';
      runId: string;
      threadId: string;
      question: AskUserQuestionPayload;
    }
  | {
      kind: 'a2ui';
      runId: string;
      threadId: string;
      message: A2uiMessage;
    }
  | {
      kind: 'tool_start';
      runId: string;
      tool: string;
      args: Record<string, unknown>;
    }
  | {
      kind: 'tool_result';
      runId: string;
      tool: string;
      ok: boolean;
      data?: unknown;
      error?: string;
    }
  | {
      kind: 'token';
      runId: string;
      content: string;
    }
  | {
      kind: 'done';
      runId: string;
      threadId: string;
      finalResponse: string;
      blocked?: boolean;
      awaitingUser?: boolean;
    }
  | {
      kind: 'error';
      runId: string;
      message: string;
    };
