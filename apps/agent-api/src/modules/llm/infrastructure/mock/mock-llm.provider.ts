import { DELETE_DENIED_MESSAGE, type AllowedMcpToolName } from '@repo/shared-types';
import {
  buildCreateItemQuestion,
  buildCreateOrderQuestion,
  buildUpdateOrderStatusQuestion,
  buildUpdateStockQuestion,
  isInformationalQuestion,
} from '../../domain/elicitation-question.builder';
import type {
  LlmPlanInput,
  LlmPlanResult,
  LlmProvider,
  LlmStreamInput,
} from '../../domain/llm-provider.port';
import {
  extractExplicitQuantity,
  extractExplicitStockUpdate,
  extractOrderStatus,
  findItemInText,
  parseExplicitCreateItem,
  parseKeyValueArgs,
  resolveExplicitOrContextualItemId,
  resolveExplicitOrContextualOrderId,
} from './entity-extractor';
import {
  answerGeneralQuestion,
  formatCapabilityCatalog,
  formatHowToGuide,
  formatMockStreamOutput,
} from './response-formatter';

export class MockLlmProvider implements LlmProvider {
  readonly name = 'mock-llm';

  async plan(input: LlmPlanInput): Promise<LlmPlanResult> {
    const trimmed = input.userMessage.trim();
    const lower = trimmed.toLowerCase();
    const kv = parseKeyValueArgs(trimmed);
    const allowed = new Set<string>(input.allowedTools.map((t) => t.name));

    const requireAllowed = (tool: AllowedMcpToolName, roleHint: string): LlmPlanResult | null => {
      if (allowed.has(tool)) return null;
      return {
        kind: 'direct_answer',
        text: `현재 역할(**${input.claims.role}**)에는 \`${tool}\` 실행 권한이 없습니다. ${roleHint} 계정으로 전환해 주세요.`,
      };
    };

    if (/삭제|지워|지우|제거|\/delete_item|\/delete_order|\bdelete\b|\bremove\b/i.test(trimmed)) {
      return { kind: 'direct_answer', text: DELETE_DENIED_MESSAGE };
    }

    const slashResult = this.planSlashCommand(lower, trimmed, kv, input, requireAllowed);
    if (slashResult) return slashResult;

    if (
      /(mcp|툴|도구|명령어|기능).*(목록|리스트|뭐|무엇|어떤|알려|보여|종류|있어|있나|가능)|도움말|\bhelp\b|뭘\s*할\s*수\s*있/i.test(
        trimmed,
      )
    ) {
      return { kind: 'direct_answer', text: formatCapabilityCatalog(input) };
    }

    if (isInformationalQuestion(trimmed)) {
      const howTo = formatHowToGuide(trimmed, input);
      if (howTo) return { kind: 'direct_answer', text: howTo };
    }

    if (/(요약|리포트|통계|자산|전체\s*현황|현황\s*알려|브리핑)/.test(trimmed)) {
      return { kind: 'tool_call', tool: 'get_inventory_summary', args: {} };
    }

    if (
      /주문/.test(trimmed) &&
      /(목록|내역|리스트|보여|조회|확인|최근|몇\s*건|현황)/.test(trimmed) &&
      !/(생성|등록|접수|넣어|추가|해줘|할게|부탁)/.test(trimmed)
    ) {
      const status = extractOrderStatus(trimmed, kv);
      return { kind: 'tool_call', tool: 'list_orders', args: status ? { status } : {} };
    }

    const writeResult = this.planNaturalWriteIntent(trimmed, kv, input, requireAllowed);
    if (writeResult) return writeResult;

    if (
      /(부족|적은|경고).*(품목|재고)|(?:품목|재고).*(목록|리스트|보여|조회|검색|찾아|얼마|가격|있어)|^(품목|재고)\s*(보여|조회|목록)/.test(
        trimmed,
      ) ||
      findItemInText(trimmed, input.catalog) !== null
    ) {
      const lowStockOnly = /(부족|적은|경고|품절)/.test(trimmed);
      const matchedItem = lowStockOnly ? null : findItemInText(trimmed, input.catalog);
      return {
        kind: 'tool_call',
        tool: 'list_items',
        args: {
          ...(lowStockOnly ? { low_stock_only: true } : {}),
          ...(matchedItem ? { query: matchedItem.id } : {}),
        },
      };
    }

    return { kind: 'direct_answer', text: answerGeneralQuestion(trimmed, input) };
  }

  private planSlashCommand(
    lower: string,
    trimmed: string,
    kv: Record<string, string>,
    input: LlmPlanInput,
    requireAllowed: (tool: AllowedMcpToolName, roleHint: string) => LlmPlanResult | null,
  ): LlmPlanResult | null {
    if (lower.startsWith('/get_inventory_summary')) {
      return { kind: 'tool_call', tool: 'get_inventory_summary', args: {} };
    }
    if (lower.startsWith('/list_orders')) {
      const status = extractOrderStatus(trimmed, kv);
      return { kind: 'tool_call', tool: 'list_orders', args: status ? { status } : {} };
    }
    if (lower.startsWith('/list_items')) {
      const lowStockOnly = kv.low_stock_only === 'true' || /부족|적은/.test(trimmed);
      return {
        kind: 'tool_call',
        tool: 'list_items',
        args: {
          ...(kv.query ? { query: kv.query } : {}),
          ...(lowStockOnly ? { low_stock_only: true } : {}),
        },
      };
    }
    if (lower.startsWith('/update_order_status')) {
      return this.planUpdateOrderStatus(
        trimmed,
        kv,
        input,
        requireAllowed,
        '주문 상태를 변경하기 전에 대상 주문과 변경할 상태를 확인해 주세요.',
      );
    }
    if (lower.startsWith('/create_item')) {
      return this.planCreateItem(
        trimmed,
        kv,
        requireAllowed,
        '신규 품목을 등록하기 전에 빠진 정보를 입력해 주세요.',
      );
    }
    if (lower.startsWith('/update_item_stock')) {
      return this.planUpdateStock(
        trimmed,
        kv,
        input,
        requireAllowed,
        '재고를 수정하기 전에 대상 품목과 수량을 확인해 주세요.',
      );
    }
    if (lower.startsWith('/create_order')) {
      return this.planCreateOrder(
        trimmed,
        kv,
        input,
        requireAllowed,
        '주문을 접수하기 전에 품목과 수량을 확인해 주세요.',
      );
    }
    return null;
  }

  private planNaturalWriteIntent(
    trimmed: string,
    kv: Record<string, string>,
    input: LlmPlanInput,
    requireAllowed: (tool: AllowedMcpToolName, roleHint: string) => LlmPlanResult | null,
  ): LlmPlanResult | null {
    if (
      (/ORD-[A-Z0-9-]+/i.test(trimmed) || /주문/.test(trimmed)) &&
      /(취소|확정|승인|대기|보류|상태\s*변경)/.test(trimmed) &&
      !/(보여|조회|목록|내역|리스트)/.test(trimmed)
    ) {
      return this.planUpdateOrderStatus(
        trimmed,
        kv,
        input,
        requireAllowed,
        '상태를 변경할 주문과 목표 상태를 아래에서 확정해 주세요.',
      );
    }

    if (/(품목|상품|제품).*(등록|추가|생성|신규|만들)|신제품\s*등록|새\s*품목/.test(trimmed)) {
      return this.planCreateItem(
        trimmed,
        kv,
        requireAllowed,
        '새 품목을 등록하기 전에 품목명·초기 재고·단가를 확정해 주세요.',
      );
    }

    if (
      /(재고.*(수정|변경|업데이트|입고|출고|추가|늘려|줄여|채워|맞춰|조정|보충|차감))|(입고|출고|보충|채워)(?:해|하|해줘|시켜)/.test(
        trimmed,
      )
    ) {
      return this.planUpdateStock(
        trimmed,
        kv,
        input,
        requireAllowed,
        '재고 변경을 진행하기 전에 품목과 수량을 확정해 주세요.',
      );
    }

    if (
      /(주문|발주).*(생성|등록|접수|넣어|추가|해줘|할게|부탁|진행|하고\s*싶)|\d+\s*개\s*(?:주문|발주)/.test(
        trimmed,
      )
    ) {
      return this.planCreateOrder(
        trimmed,
        kv,
        input,
        requireAllowed,
        '주문을 접수하기 전에 아래 항목에서 품목과 수량을 확정해 주세요.',
      );
    }

    return null;
  }

  private planUpdateOrderStatus(
    trimmed: string,
    kv: Record<string, string>,
    input: LlmPlanInput,
    requireAllowed: (tool: AllowedMcpToolName, roleHint: string) => LlmPlanResult | null,
    leadText: string,
  ): LlmPlanResult {
    const denied = requireAllowed('update_order_status', '담당자(staff) 또는 관리자(admin)');
    if (denied) return denied;
    const orderId = resolveExplicitOrContextualOrderId(trimmed, kv, input.history);
    const status = extractOrderStatus(trimmed, kv);
    if (!orderId || !status) {
      return {
        kind: 'ask_user',
        leadText,
        question: buildUpdateOrderStatusQuestion(input.catalog, {
          order_id: orderId ?? undefined,
          status,
        }),
      };
    }
    return { kind: 'tool_call', tool: 'update_order_status', args: { order_id: orderId, status } };
  }

  private planCreateItem(
    trimmed: string,
    kv: Record<string, string>,
    requireAllowed: (tool: AllowedMcpToolName, roleHint: string) => LlmPlanResult | null,
    leadText: string,
  ): LlmPlanResult {
    const denied = requireAllowed('create_item', '관리자(admin)');
    if (denied) return denied;
    const parsed = parseExplicitCreateItem(trimmed, kv);
    if (!parsed.name || parsed.stock === undefined || parsed.price === undefined) {
      return {
        kind: 'ask_user',
        leadText,
        question: buildCreateItemQuestion(parsed),
      };
    }
    return { kind: 'tool_call', tool: 'create_item', args: parsed };
  }

  private planUpdateStock(
    trimmed: string,
    kv: Record<string, string>,
    input: LlmPlanInput,
    requireAllowed: (tool: AllowedMcpToolName, roleHint: string) => LlmPlanResult | null,
    leadText: string,
  ): LlmPlanResult {
    const denied = requireAllowed('update_item_stock', '관리자(admin)');
    if (denied) return denied;
    const itemId = resolveExplicitOrContextualItemId(trimmed, kv, input.history, input.catalog);
    const patch = extractExplicitStockUpdate(trimmed, kv);
    if (!itemId || !patch) {
      return {
        kind: 'ask_user',
        leadText,
        question: buildUpdateStockQuestion(input.catalog, { item_id: itemId ?? undefined }),
      };
    }
    return { kind: 'tool_call', tool: 'update_item_stock', args: { item_id: itemId, ...patch } };
  }

  private planCreateOrder(
    trimmed: string,
    kv: Record<string, string>,
    input: LlmPlanInput,
    requireAllowed: (tool: AllowedMcpToolName, roleHint: string) => LlmPlanResult | null,
    leadText: string,
  ): LlmPlanResult {
    const denied = requireAllowed('create_order', '담당자(staff) 또는 관리자(admin)');
    if (denied) return denied;
    const itemId = resolveExplicitOrContextualItemId(trimmed, kv, input.history, input.catalog);
    const qty = extractExplicitQuantity(trimmed, kv);
    if (!itemId || qty === null) {
      return {
        kind: 'ask_user',
        leadText,
        question: buildCreateOrderQuestion(input.catalog, {
          item_id: itemId ?? undefined,
          qty: qty ?? undefined,
        }),
      };
    }
    return { kind: 'tool_call', tool: 'create_order', args: { item_id: itemId, qty } };
  }

  async *streamResponse(input: LlmStreamInput): AsyncGenerator<string> {
    const fullText = formatMockStreamOutput(input);
    const chunkSize = 10;
    for (let i = 0; i < fullText.length; i += chunkSize) {
      yield fullText.slice(i, i + chunkSize);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}
