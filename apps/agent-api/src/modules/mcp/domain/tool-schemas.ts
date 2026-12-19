import {
  type AllowedMcpToolName,
  type McpToolDescriptor,
  OrderStatusSchema,
  TOOL_POLICY_TABLE,
} from '@repo/shared-types';
import { z } from 'zod';

export const ListItemsArgsSchema = z.object({
  query: z.string().trim().optional(),
  low_stock_only: z.coerce.boolean().optional(),
});

export const ListOrdersArgsSchema = z.object({
  status: OrderStatusSchema.optional(),
});

export const CreateOrderArgsSchema = z.object({
  item_id: z.string().trim().min(1),
  qty: z.coerce.number().int().min(1),
});

export const UpdateOrderStatusArgsSchema = z.object({
  order_id: z.string().trim().min(1),
  status: OrderStatusSchema,
});

export const CreateItemArgsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  stock: z.coerce.number().int().min(0),
  price: z.coerce.number().int().min(0),
});

export const UpdateItemStockArgsSchema = z
  .object({
    item_id: z.string().trim().min(1),
    stock: z.coerce.number().int().min(0).optional(),
    delta: z.coerce.number().int().optional(),
  })
  .refine((v) => v.stock !== undefined || v.delta !== undefined, {
    message: 'stock 또는 delta 중 하나를 지정해야 합니다.',
  });

export function descriptorOf(name: AllowedMcpToolName): McpToolDescriptor {
  const rule = TOOL_POLICY_TABLE[name];
  return {
    name: rule.tool,
    slashCommand: rule.slashCommand,
    description: rule.summary,
    template: rule.template,
    allowedRoles: rule.allowedRoles,
    inputSchema: rule.inputSchema,
  };
}
