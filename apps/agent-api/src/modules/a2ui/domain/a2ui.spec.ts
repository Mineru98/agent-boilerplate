import { describe, expect, it } from 'vitest';
import { buildCreateOrderQuestion } from '../../llm/domain/elicitation-question.builder';
import { resolveA2uiAction } from './a2ui-action.resolver';
import { foldA2uiMessagesToSurfaces, validateA2uiMessages } from './a2ui-catalog.validator';
import {
  buildElicitationSurfaceMessages,
  buildToolResultSurfaceMessages,
} from './a2ui-surface.builder';

describe('A2UI domain', () => {
  it('builds valid progressive A2UI messages from elicitation question and folds into surface state', () => {
    const question = buildCreateOrderQuestion(
      {
        items: [
          {
            id: 'ITEM-A1',
            tenant_id: 'tenant-a',
            name: 'NFC 리더기',
            stock: 12,
            price: 50000,
            updated_at: '2026-12-19T00:00:00.000Z',
          },
        ],
        orders: [],
      },
      { qty: 3 },
    );

    const rawMessages = buildElicitationSurfaceMessages(question);
    const validated = validateA2uiMessages(rawMessages);
    expect(validated).toHaveLength(3);
    expect(validated.map((m) => m.type)).toEqual([
      'createSurface',
      'updateComponents',
      'updateDataModel',
    ]);

    const surfaces = foldA2uiMessagesToSurfaces(validated);
    expect(surfaces).toHaveLength(1);
    expect(surfaces[0]!.rootId).toBe('root');
    expect(surfaces[0]!.dataModel).toEqual({
      form: { item_id: 'ITEM-A1', qty: '3' },
    });
    expect(surfaces[0]!.motion?.preset).toBe('spring-up');
  });

  it('enforces RBAC when building inventory summary surface action buttons', () => {
    const summaryData = {
      tenant_id: 'tenant-a' as const,
      item_count: 2,
      total_stock: 15,
      total_asset_value: 750000,
      low_stock_threshold: 10,
      low_stock_items: [
        {
          id: 'ITEM-A1',
          tenant_id: 'tenant-a' as const,
          name: 'NFC 리더기',
          stock: 4,
          price: 50000,
          updated_at: '2026-12-19T00:00:00.000Z',
        },
      ],
      order_counts: { total: 1, confirmed: 1, pending: 0, cancelled: 0 },
    };

    const viewerMessages = buildToolResultSurfaceMessages(
      { tool: 'get_inventory_summary', args: {}, ok: true, data: summaryData },
      new Set(['list_items', 'list_orders', 'get_inventory_summary']),
    );
    const viewerSurface = foldA2uiMessagesToSurfaces(viewerMessages)[0]!;
    expect(viewerSurface.components['quick-order-btn']).toBeUndefined();
    expect(viewerSurface.components['quick-stock-btn']).toBeUndefined();
    expect(viewerSurface.components['low-item-0']?.props?.action).toBeUndefined();

    const adminMessages = buildToolResultSurfaceMessages(
      { tool: 'get_inventory_summary', args: {}, ok: true, data: summaryData },
      new Set(['list_items', 'create_order', 'update_item_stock', 'get_inventory_summary']),
    );
    const adminSurface = foldA2uiMessagesToSurfaces(adminMessages)[0]!;
    expect(adminSurface.components['quick-order-btn']).toBeDefined();
    expect(adminSurface.components['quick-stock-btn']).toBeDefined();
    expect(adminSurface.components['low-item-0']?.props?.action).toBeDefined();
  });

  it('resolves A2UI submit_tool, quick_tool, and cancel_surface actions', () => {
    const stockAdd = resolveA2uiAction({
      surfaceId: 's1',
      actionName: 'submit_tool',
      targetTool: 'update_item_stock',
      dataModel: { form: { item_id: 'ITEM-A1', mode: 'delta_add', amount: '20' } },
    });
    expect(stockAdd).toMatchObject({
      kind: 'tool_call',
      tool: 'update_item_stock',
      args: { item_id: 'ITEM-A1', delta: 20 },
    });

    const quick = resolveA2uiAction({
      surfaceId: 's2',
      actionName: 'quick_tool',
      targetTool: 'create_order',
      context: { item_id: 'ITEM-A1', qty: 1 },
    });
    expect(quick).toMatchObject({
      kind: 'tool_call',
      tool: 'create_order',
      args: { item_id: 'ITEM-A1', qty: 1 },
    });

    const cancelled = resolveA2uiAction({
      surfaceId: 's3',
      actionName: 'cancel_surface',
    });
    expect(cancelled.kind).toBe('cancelled');
  });
});
