import type { ActorType, Role } from './auth.js';

export const ALLOWED_MCP_TOOLS = [
  'list_items',
  'list_orders',
  'get_inventory_summary',
  'create_order',
  'update_order_status',
  'create_item',
  'update_item_stock',
] as const;
export type AllowedMcpToolName = (typeof ALLOWED_MCP_TOOLS)[number];

export const DENIED_DELETE_TOOLS = ['delete_item', 'delete_order'] as const;
export type DeniedDeleteToolName = (typeof DENIED_DELETE_TOOLS)[number];

export const DELETE_DENIED_MESSAGE =
  '보안 정책상 삭제는 에이전트로 실행할 수 없습니다. 화면의 삭제 버튼을 직접 눌러주세요.';

export interface ToolPolicyRule {
  tool: AllowedMcpToolName;
  allowedRoles: readonly Role[];
  allowedActors: readonly ActorType[];
  slashCommand: string;
  summary: string;
  template: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
    required?: readonly string[];
  };
}

export const TOOL_POLICY_TABLE: Record<AllowedMcpToolName, ToolPolicyRule> = {
  list_items: {
    tool: 'list_items',
    allowedRoles: ['viewer', 'staff', 'admin'],
    allowedActors: ['human', 'agent'],
    slashCommand: '/list_items',
    summary: '현재 회사의 품목 목록을 조회하거나 검색·재고 부족 필터로 확인합니다.',
    template: '/list_items 현재 재고 목록 보여줘',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '품목명 또는 코드 검색어 (선택)' },
        low_stock_only: {
          type: 'boolean',
          description: 'true면 재고 10개 이하 부족 품목만 반환 (선택)',
        },
      },
    },
  },
  list_orders: {
    tool: 'list_orders',
    allowedRoles: ['viewer', 'staff', 'admin'],
    allowedActors: ['human', 'agent'],
    slashCommand: '/list_orders',
    summary: '현재 회사의 주문 내역을 상태별로 조회합니다.',
    template: '/list_orders 최근 주문 내역 보여줘',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          description: '주문 상태 필터: confirmed | pending | cancelled (선택)',
        },
      },
    },
  },
  get_inventory_summary: {
    tool: 'get_inventory_summary',
    allowedRoles: ['viewer', 'staff', 'admin'],
    allowedActors: ['human', 'agent'],
    slashCommand: '/get_inventory_summary',
    summary: '총 품목 수, 총 재고 자산, 재고 부족 품목, 주문 현황 요약 리포트를 생성합니다.',
    template: '/get_inventory_summary 재고·주문 현황 요약해줘',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  create_order: {
    tool: 'create_order',
    allowedRoles: ['staff', 'admin'],
    allowedActors: ['human', 'agent'],
    slashCommand: '/create_order',
    summary: '품목 코드 또는 품목명과 수량으로 새 주문을 접수합니다.',
    template: '/create_order item_id=ITEM-A1 qty=2',
    inputSchema: {
      type: 'object',
      properties: {
        item_id: { type: 'string', description: '주문할 품목 ID 또는 품목명' },
        qty: { type: 'number', description: '주문 수량 (1 이상)' },
      },
      required: ['item_id', 'qty'],
    },
  },
  update_order_status: {
    tool: 'update_order_status',
    allowedRoles: ['staff', 'admin'],
    allowedActors: ['human', 'agent'],
    slashCommand: '/update_order_status',
    summary: '주문 상태를 확정·대기·취소로 변경합니다 (취소 시 재고 자동 복구).',
    template: '/update_order_status order_id=ORD-A101 status=cancelled',
    inputSchema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: '변경할 주문 ID' },
        status: { type: 'string', description: '변경할 상태: confirmed | pending | cancelled' },
      },
      required: ['order_id', 'status'],
    },
  },
  create_item: {
    tool: 'create_item',
    allowedRoles: ['admin'],
    allowedActors: ['human', 'agent'],
    slashCommand: '/create_item',
    summary: '새 품목을 등록합니다 (관리자 전용).',
    template: '/create_item name="NFC 결제 리더기" stock=20 price=85000',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '품목명' },
        stock: { type: 'number', description: '초기 재고 수량 (0 이상)' },
        price: { type: 'number', description: '단가 (원, 0 이상)' },
      },
      required: ['name', 'stock', 'price'],
    },
  },
  update_item_stock: {
    tool: 'update_item_stock',
    allowedRoles: ['admin'],
    allowedActors: ['human', 'agent'],
    slashCommand: '/update_item_stock',
    summary: '품목 재고를 절대값 또는 증감(delta)으로 수정합니다 (관리자 전용).',
    template: '/update_item_stock item_id=ITEM-A1 stock=50',
    inputSchema: {
      type: 'object',
      properties: {
        item_id: { type: 'string', description: '수정할 품목 ID 또는 품목명' },
        stock: { type: 'number', description: '설정할 절대 재고 수량 (0 이상, delta와 택1)' },
        delta: {
          type: 'number',
          description: '현재 재고에 더하거나 뺄 수량 (예: +20, -5, stock과 택1)',
        },
      },
      required: ['item_id'],
    },
  },
};

export type PolicyDecision =
  | { kind: 'allow'; tool: AllowedMcpToolName; rule: ToolPolicyRule }
  | {
      kind: 'deny';
      tool: string;
      code: 'DELETE_FORBIDDEN' | 'ROLE_FORBIDDEN' | 'ACTOR_FORBIDDEN' | 'UNKNOWN_TOOL';
      message: string;
    };

export interface McpToolDescriptor {
  name: AllowedMcpToolName;
  slashCommand: string;
  description: string;
  template: string;
  allowedRoles: readonly Role[];
  inputSchema: ToolPolicyRule['inputSchema'];
}

export interface McpToolCallRequest {
  name: string;
  arguments?: Record<string, unknown>;
}

export interface McpToolCallResult {
  tool: string;
  ok: boolean;
  data?: unknown;
  error?: {
    code: string;
    message: string;
  };
}
