import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { AllowedMcpToolName, McpToolDescriptor } from '@repo/shared-types';
import type { ZodType } from 'zod';
import { ERP_PORT, type ErpPort } from '../domain/erp.port';
import type { RegisteredMcpTool } from '../domain/mcp-tool.types';
import {
  CreateItemArgsSchema,
  CreateOrderArgsSchema,
  descriptorOf,
  ListItemsArgsSchema,
  ListOrdersArgsSchema,
  UpdateItemStockArgsSchema,
  UpdateOrderStatusArgsSchema,
} from '../domain/tool-schemas';

function parseToolArgs<T>(schema: ZodType<T>, rawArgs: Record<string, unknown>): T {
  const parsed = schema.safeParse(rawArgs);
  if (!parsed.success) {
    throw new BadRequestException({
      code: 'INVALID_TOOL_ARGS',
      message: parsed.error.issues.map((i) => i.message).join(', '),
    });
  }
  return parsed.data;
}

@Injectable()
export class ToolRegistry {
  private readonly tools = new Map<AllowedMcpToolName, RegisteredMcpTool>();

  constructor(@Inject(ERP_PORT) private readonly erp: ErpPort) {
    this.register({
      descriptor: descriptorOf('list_items'),
      execute: async (rawToken, rawArgs) => {
        const data = parseToolArgs(ListItemsArgsSchema, rawArgs);
        return this.erp.listItems(rawToken, {
          query: data.query,
          lowStockOnly: data.low_stock_only,
        });
      },
    });

    this.register({
      descriptor: descriptorOf('list_orders'),
      execute: async (rawToken, rawArgs) => {
        const data = parseToolArgs(ListOrdersArgsSchema, rawArgs);
        return this.erp.listOrders(rawToken, data.status);
      },
    });

    this.register({
      descriptor: descriptorOf('get_inventory_summary'),
      execute: async (rawToken) => this.erp.getInventorySummary(rawToken),
    });

    this.register({
      descriptor: descriptorOf('create_order'),
      execute: async (rawToken, rawArgs) => {
        const data = parseToolArgs(CreateOrderArgsSchema, rawArgs);
        const resolvedId = await this.resolveItemId(rawToken, data.item_id);
        return this.erp.createOrder(rawToken, { item_id: resolvedId, qty: data.qty });
      },
    });

    this.register({
      descriptor: descriptorOf('update_order_status'),
      execute: async (rawToken, rawArgs) => {
        const data = parseToolArgs(UpdateOrderStatusArgsSchema, rawArgs);
        return this.erp.updateOrderStatus(rawToken, data);
      },
    });

    this.register({
      descriptor: descriptorOf('create_item'),
      execute: async (rawToken, rawArgs) => {
        const data = parseToolArgs(CreateItemArgsSchema, rawArgs);
        return this.erp.createItem(rawToken, data);
      },
    });

    this.register({
      descriptor: descriptorOf('update_item_stock'),
      execute: async (rawToken, rawArgs) => {
        const data = parseToolArgs(UpdateItemStockArgsSchema, rawArgs);
        const resolvedId = await this.resolveItemId(rawToken, data.item_id);
        return this.erp.updateItemStock(rawToken, {
          item_id: resolvedId,
          stock: data.stock,
          delta: data.delta,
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
