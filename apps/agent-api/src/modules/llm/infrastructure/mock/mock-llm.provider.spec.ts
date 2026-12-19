import {
  DELETE_DENIED_MESSAGE,
  TOOL_POLICY_TABLE,
  type ChatMessageDto,
  type JwtClaims,
  type McpToolDescriptor,
} from '@repo/shared-types';
import { describe, expect, it } from 'vitest';
import type { TenantCatalogSnapshot } from '../../domain/llm-provider.port';
import { MockLlmProvider } from './mock-llm.provider';

const allDescriptors: McpToolDescriptor[] = Object.values(TOOL_POLICY_TABLE).map((rule) => ({
  name: rule.tool,
  slashCommand: rule.slashCommand,
  description: rule.summary,
  template: rule.template,
  allowedRoles: rule.allowedRoles,
  inputSchema: rule.inputSchema,
}));

const catalog: TenantCatalogSnapshot = {
  items: [
    {
      id: 'ITEM-A1',
      tenant_id: 'tenant-a',
      name: '토스 포스 단말기 Mini',
      stock: 24,
      price: 189000,
      updated_at: '2026-12-19T00:00:00Z',
    },
    {
      id: 'ITEM-A2',
      tenant_id: 'tenant-a',
      name: '열전사 영수증 롤 (50입)',
      stock: 120,
      price: 32000,
      updated_at: '2026-12-19T00:00:00Z',
    },
    {
      id: 'ITEM-A3',
      tenant_id: 'tenant-a',
      name: '무선 바코드 스캐너 Pro',
      stock: 8,
      price: 79000,
      updated_at: '2026-12-19T00:00:00Z',
    },
  ],
  orders: [
    {
      id: 'ORD-A101',
      tenant_id: 'tenant-a',
      item_id: 'ITEM-A1',
      item_name: '토스 포스 단말기 Mini',
      qty: 2,
      status: 'confirmed',
      created_by: 'staff-a',
      created_at: '2026-12-19T00:00:00Z',
    },
  ],
};

function claimsFor(role: JwtClaims['role']): JwtClaims {
  return {
    sub: `${role}-a`,
    tenant_id: 'tenant-a',
    role,
    actor_type: 'agent',
    exp: Math.floor(Date.now() / 1000) + 600,
  };
}

describe('MockLlmProvider contextual tool routing', () => {
  const provider = new MockLlmProvider();

  it('routes order list inquiries to list_orders instead of create_order', async () => {
    const plan = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '최근 주문 내역 보여줘',
      allowedTools: allDescriptors,
      history: [],
      catalog,
    });
    expect(plan).toEqual({ kind: 'tool_call', tool: 'list_orders', args: {} });
  });

  it('matches item by Korean product name for create_order', async () => {
    const plan = await provider.plan({
      claims: claimsFor('staff'),
      userMessage: '무선 바코드 스캐너 3개 주문해줘',
      allowedTools: allDescriptors.filter((t) => t.allowedRoles.includes('staff')),
      history: [],
      catalog,
    });
    expect(plan).toEqual({
      kind: 'tool_call',
      tool: 'create_order',
      args: { item_id: 'ITEM-A3', qty: 3 },
    });
  });

  it('uses conversation history to resolve follow-up restock requests with delta', async () => {
    const history: ChatMessageDto[] = [
      {
        id: 'm1',
        thread_id: 't1',
        role: 'user',
        content: '재고 부족한 품목 보여줘',
        created_at: '2026-12-19T00:00:00Z',
      },
      {
        id: 'm2',
        thread_id: 't1',
        role: 'assistant',
        content: '### 재고 부족 주의 품목\n| `ITEM-A3` | 무선 바코드 스캐너 Pro | **8개** |',
        created_at: '2026-12-19T00:00:01Z',
      },
    ];

    const plan = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '그거 15개 추가 입고해줘',
      allowedTools: allDescriptors,
      history,
      catalog,
    });
    expect(plan).toEqual({
      kind: 'tool_call',
      tool: 'update_item_stock',
      args: { item_id: 'ITEM-A3', delta: 15 },
    });
  });

  it('routes inventory summary, low stock filter, order cancellation, and new item creation', async () => {
    const summaryPlan = await provider.plan({
      claims: claimsFor('viewer'),
      userMessage: '전체 재고 현황 요약해줘',
      allowedTools: allDescriptors.filter((t) => t.allowedRoles.includes('viewer')),
      history: [],
      catalog,
    });
    expect(summaryPlan).toEqual({ kind: 'tool_call', tool: 'get_inventory_summary', args: {} });

    const lowStockPlan = await provider.plan({
      claims: claimsFor('viewer'),
      userMessage: '재고 부족한 품목 알려줘',
      allowedTools: allDescriptors.filter((t) => t.allowedRoles.includes('viewer')),
      history: [],
      catalog,
    });
    expect(lowStockPlan).toEqual({
      kind: 'tool_call',
      tool: 'list_items',
      args: { low_stock_only: true },
    });

    const cancelPlan = await provider.plan({
      claims: claimsFor('staff'),
      userMessage: 'ORD-A101 주문 취소해줘',
      allowedTools: allDescriptors.filter((t) => t.allowedRoles.includes('staff')),
      history: [],
      catalog,
    });
    expect(cancelPlan).toEqual({
      kind: 'tool_call',
      tool: 'update_order_status',
      args: { order_id: 'ORD-A101', status: 'cancelled' },
    });

    const createItemPlan = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '새 품목 NFC 리더기 등록해줘 재고 20개 단가 85000원',
      allowedTools: allDescriptors,
      history: [],
      catalog,
    });
    expect(createItemPlan).toEqual({
      kind: 'tool_call',
      tool: 'create_item',
      args: { name: 'NFC 리더기', stock: 20, price: 85000 },
    });
  });

  it('blocks delete requests with exact guidance message', async () => {
    const plan = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '바코드 스캐너 삭제해줘',
      allowedTools: allDescriptors,
      history: [],
      catalog,
    });
    expect(plan).toEqual({ kind: 'direct_answer', text: DELETE_DENIED_MESSAGE });
  });

  it('answers how-to questions without executing mutating tools', async () => {
    const plan = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '주문 추가 하려면 어떤걸 내가 알려줘야하니?',
      allowedTools: allDescriptors,
      history: [],
      catalog,
    });
    expect(plan.kind).toBe('direct_answer');
    if (plan.kind === 'direct_answer') {
      expect(plan.text).toContain('주문 품목');
      expect(plan.text).toContain('주문 수량');
    }
  });

  it('triggers ask_user interactive elicitation when write params are missing', async () => {
    const plan = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '주문 추가해줘',
      allowedTools: allDescriptors,
      history: [],
      catalog,
    });
    expect(plan.kind).toBe('ask_user');
    if (plan.kind === 'ask_user') {
      expect(plan.question.targetTool).toBe('create_order');
      expect(plan.question.fields.map((f) => f.id)).toEqual(['item_id', 'qty']);
    }

    const partialOrder = await provider.plan({
      claims: claimsFor('staff'),
      userMessage: '바코드 스캐너 주문해줘',
      allowedTools: allDescriptors.filter((t) => t.allowedRoles.includes('staff')),
      history: [],
      catalog,
    });
    expect(partialOrder.kind).toBe('ask_user');
    if (partialOrder.kind === 'ask_user') {
      expect(partialOrder.question.prefilledArgs.item_id).toBe('ITEM-A3');
    }
  });

  it('lists MCP capabilities and answers out-of-MCP general questions directly', async () => {
    const mcpList = await provider.plan({
      claims: claimsFor('viewer'),
      userMessage: '전체 MCP 툴 리스트 뭐가 있어?',
      allowedTools: allDescriptors.filter((t) => t.allowedRoles.includes('viewer')),
      history: [],
      catalog,
    });
    expect(mcpList.kind).toBe('direct_answer');
    if (mcpList.kind === 'direct_answer') {
      expect(mcpList.text).toContain('/list_items');
      expect(mcpList.text).toContain('/update_item_stock');
    }

    const safetyStock = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '안전 재고는 보통 어떻게 계산해?',
      allowedTools: allDescriptors,
      history: [],
      catalog,
    });
    expect(safetyStock.kind).toBe('direct_answer');
    if (safetyStock.kind === 'direct_answer') {
      expect(safetyStock.text).toContain('안전 재고');
    }

    const weather = await provider.plan({
      claims: claimsFor('admin'),
      userMessage: '오늘 서울 날씨 어때?',
      allowedTools: allDescriptors,
      history: [],
      catalog,
    });
    expect(weather.kind).toBe('direct_answer');
    if (weather.kind === 'direct_answer') {
      expect(weather.text).toContain('MCP 도구에 포함되어 있지 않아');
    }
  });
});
