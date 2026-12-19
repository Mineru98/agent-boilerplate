import { ForbiddenException } from '@nestjs/common';
import { DELETE_DENIED_MESSAGE, type JwtClaims } from '@repo/shared-types';
import { describe, expect, it } from 'vitest';
import type { ErpPort } from '../domain/erp.port';
import { PolicyEngine } from '../domain/policy-engine.service';
import { DynamicMcpService } from './dynamic-mcp.service';
import { ToolRegistry } from './tool-registry.service';

const stubErp: ErpPort = {
  listItems: async () => [],
  listOrders: async () => [],
  getInventorySummary: async () => ({
    tenant_id: 'tenant-a',
    item_count: 0,
    total_stock: 0,
    total_asset_value: 0,
    low_stock_threshold: 10,
    low_stock_items: [],
    order_counts: { total: 0, confirmed: 0, pending: 0, cancelled: 0 },
  }),
  createOrder: async () => ({
    id: 'ORD-1',
    tenant_id: 'tenant-a',
    item_id: 'ITEM-A1',
    qty: 1,
    status: 'confirmed',
    created_by: 'staff-a',
    created_at: new Date().toISOString(),
  }),
  updateOrderStatus: async () => ({
    id: 'ORD-1',
    tenant_id: 'tenant-a',
    item_id: 'ITEM-A1',
    qty: 1,
    status: 'cancelled',
    created_by: 'staff-a',
    created_at: new Date().toISOString(),
  }),
  createItem: async () => ({
    id: 'ITEM-A9',
    tenant_id: 'tenant-a',
    name: 'New Item',
    stock: 10,
    price: 50000,
    updated_at: new Date().toISOString(),
  }),
  updateItemStock: async () => ({
    id: 'ITEM-A1',
    tenant_id: 'tenant-a',
    name: 'Test Item',
    stock: 10,
    price: 1000,
    updated_at: new Date().toISOString(),
  }),
};

function makeClaims(role: JwtClaims['role']): JwtClaims {
  return {
    sub: `${role}-a`,
    tenant_id: 'tenant-a',
    role,
    actor_type: 'agent',
    exp: Math.floor(Date.now() / 1000) + 600,
  };
}

describe('PolicyEngine + DynamicMcpService', () => {
  const policy = new PolicyEngine();
  const registry = new ToolRegistry(stubErp);
  const service = new DynamicMcpService(policy, registry);

  it('exposes only read tools to viewer and blocks write tools with 403', async () => {
    const viewer = makeClaims('viewer');
    const tools = service.listAllowedTools(viewer).map((t) => t.name);
    expect(tools).toEqual(['list_items', 'list_orders', 'get_inventory_summary']);
    expect(tools).not.toContain('update_item_stock');

    await expect(
      service.callTool(viewer, 'fake-token', 'update_item_stock', { item_id: 'ITEM-A1', stock: 99 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.callTool(viewer, 'fake-token', 'create_order', { item_id: 'ITEM-A1', qty: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('exposes read + order tools to staff, blocking admin stock/item tools', async () => {
    const staff = makeClaims('staff');
    const tools = service.listAllowedTools(staff).map((t) => t.name);
    expect(tools).toEqual([
      'list_items',
      'list_orders',
      'get_inventory_summary',
      'create_order',
      'update_order_status',
    ]);

    await expect(
      service.callTool(staff, 'fake-token', 'update_item_stock', { item_id: 'ITEM-A1', stock: 50 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.callTool(staff, 'fake-token', 'create_item', {
        name: 'Test',
        stock: 5,
        price: 1000,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('never registers or permits delete_item / delete_order even for admin', async () => {
    const admin = makeClaims('admin');
    const tools = service.listAllowedTools(admin).map((t) => t.name);
    expect(tools).toEqual([
      'list_items',
      'list_orders',
      'get_inventory_summary',
      'create_order',
      'update_order_status',
      'create_item',
      'update_item_stock',
    ]);

    for (const deleteTool of ['delete_item', 'delete_order']) {
      const decision = policy.evaluate(admin, deleteTool);
      expect(decision.kind).toBe('deny');
      if (decision.kind === 'deny') {
        expect(decision.code).toBe('DELETE_FORBIDDEN');
        expect(decision.message).toBe(DELETE_DENIED_MESSAGE);
      }

      await expect(
        service.callTool(admin, 'fake-token', deleteTool, { id: 'ITEM-A1' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    }
  });
});
