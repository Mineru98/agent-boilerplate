import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  type AllowedMcpToolName,
  type McpToolDescriptor,
  OrderStatusSchema,
  TOOL_POLICY_TABLE,
} from '@repo/shared-types';
import { z } from 'zod';
import { ERP_PORT, type ErpPort } from './erp-client.adapter';

export interface RegisteredMcpTool {
  descriptor: McpToolDescriptor;
  execute: (rawToken: string, rawArgs: Record<string, unknown>) => Promise<unknown>;
}

const ListItemsArgsSchema = z.object({
  query: z.string().trim().optional(),
  low_stock_only: z.coerce.boolean().optional(),
});

const ListOrdersArgsSchema = z.object({
  status: OrderStatusSchema.optional(),
});

const CreateOrderArgsSchema = z.object({
  item_id: z.string().trim().min(1),
  qty: z.coerce.number().int().min(1),
});

const UpdateOrderStatusArgsSchema = z.object({
  order_id: z.string().trim().min(1),
  status: OrderStatusSchema,
});

const CreateItemArgsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  stock: z.coerce.number().int().min(0),
  price: z.coerce.number().int().min(0),
});

const UpdateItemStockArgsSchema = z
  .object({
    item_id: z.string().trim().min(1),
    stock: z.coerce.number().int().min(0).optional(),
    delta: z.coerce.number().int().optional(),
  })
  .refine((v) => v.stock !== undefined || v.delta !== undefined, {
    message: 'stock 또는 delta 중 하나를 지정해야 합니다.',
  });

function descriptorOf(name: AllowedMcpToolName): McpToolDescriptor {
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

@Injectable()
export class ToolRegistry {
  private readonly tools = new Map<AllowedMcpToolName, RegisteredMcpTool>();

  constructor(@Inject(ERP_PORT) private readonly erp: ErpPort) {
    this.register({
      descriptor: descriptorOf('list_items'),
      execute: async (rawToken, rawArgs) => {
        const parsed = ListItemsArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          throw new BadRequestException({
            code: 'INVALID_TOOL_ARGS',
            message: parsed.error.issues.map((i) => i.message).join(', '),
          });
        }
        return this.erp.listItems(rawToken, {
          query: parsed.data.query,
          lowStockOnly: parsed.data.low_stock_only,
        });
      },
    });

    this.register({
      descriptor: descriptorOf('list_orders'),
      execute: async (rawToken, rawArgs) => {
        const parsed = ListOrdersArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          throw new BadRequestException({
            code: 'INVALID_TOOL_ARGS',
            message: parsed.error.issues.map((i) => i.message).join(', '),
          });
        }
        return this.erp.listOrders(rawToken, parsed.data.status);
      },
    });

    this.register({
      descriptor: descriptorOf('get_inventory_summary'),
      execute: async (rawToken) => this.erp.getInventorySummary(rawToken),
    });

    this.register({
      descriptor: descriptorOf('create_order'),
      execute: async (rawToken, rawArgs) => {
        const parsed = CreateOrderArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          throw new BadRequestException({
            code: 'INVALID_TOOL_ARGS',
            message: parsed.error.issues.map((i) => i.message).join(', '),
          });
        }
        const resolvedId = await this.resolveItemId(rawToken, parsed.data.item_id);
        return this.erp.createOrder(rawToken, { item_id: resolvedId, qty: parsed.data.qty });
      },
    });

    this.register({
      descriptor: descriptorOf('update_order_status'),
      execute: async (rawToken, rawArgs) => {
        const parsed = UpdateOrderStatusArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          throw new BadRequestException({
            code: 'INVALID_TOOL_ARGS',
            message: parsed.error.issues.map((i) => i.message).join(', '),
          });
        }
        return this.erp.updateOrderStatus(rawToken, parsed.data);
      },
    });

    this.register({
      descriptor: descriptorOf('create_item'),
      execute: async (rawToken, rawArgs) => {
        const parsed = CreateItemArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          throw new BadRequestException({
            code: 'INVALID_TOOL_ARGS',
            message: parsed.error.issues.map((i) => i.message).join(', '),
          });
        }
        return this.erp.createItem(rawToken, parsed.data);
      },
    });

    this.register({
      descriptor: descriptorOf('update_item_stock'),
      execute: async (rawToken, rawArgs) => {
        const parsed = UpdateItemStockArgsSchema.safeParse(rawArgs);
        if (!parsed.success) {
          throw new BadRequestException({
            code: 'INVALID_TOOL_ARGS',
            message: parsed.error.issues.map((i) => i.message).join(', '),
          });
        }
        const resolvedId = await this.resolveItemId(rawToken, parsed.data.item_id);
        return this.erp.updateItemStock(rawToken, {
          item_id: resolvedId,
          stock: parsed.data.stock,
          delta: parsed.data.delta,
        });
      },
    });
  }

  private async resolveItemId(rawToken: string, candidate: string): Promise<string> {
    if (/^ITEM-[A-Z0-9-]+$/i.test(candidate)) {
      return candidate.toUpperCase();
    }
    const items = await this.erp.listItems(rawToken);
    const needle = candidate.toLowerCase();
    const matched = items.find(
      (item) =>
        item.id.toLowerCase() === needle ||
        item.name.toLowerCase().includes(needle) ||
        needle.includes(item.name.toLowerCase()),
    );
    return matched ? matched.id : candidate;
  }

  private register(tool: RegisteredMcpTool): void {
    this.tools.set(tool.descriptor.name, tool);
  }

  listDescriptors(): McpToolDescriptor[] {
    return Array.from(this.tools.values()).map((entry) => entry.descriptor);
  }

  get(name: AllowedMcpToolName): RegisteredMcpTool | undefined {
    return this.tools.get(name);
  }
}
