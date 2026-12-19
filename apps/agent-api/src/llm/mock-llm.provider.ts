import {
  DELETE_DENIED_MESSAGE,
  TOOL_POLICY_TABLE,
  type AllowedMcpToolName,
  type ChatMessageDto,
  type InventorySummaryDto,
  type ItemDto,
  type OrderDto,
  type OrderStatus,
} from '@repo/shared-types';
import {
  buildCreateItemQuestion,
  buildCreateOrderQuestion,
  buildUpdateOrderStatusQuestion,
  buildUpdateStockQuestion,
  isInformationalQuestion,
} from './ask-user.builder';
import type {
  LlmPlanInput,
  LlmPlanResult,
  LlmProvider,
  LlmStreamInput,
  TenantCatalogSnapshot,
} from './llm-provider.interface';

function parseKeyValueArgs(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  const regex = /(\w+)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const key = match[1];
    const value = match[2] ?? match[3] ?? match[4];
    if (key && value) {
      result[key] = value;
    }
  }
  return result;
}

function findItemInText(text: string, catalog: TenantCatalogSnapshot): ItemDto | null {
  const idMatch = text.match(/\bITEM-[A-Z0-9-]+\b/i);
  if (idMatch) {
    const targetId = idMatch[0].toUpperCase();
    return catalog.items.find((i) => i.id.toUpperCase() === targetId) ?? null;
  }

  const normalized = text.toLowerCase();
  let best: { item: ItemDto; score: number } | null = null;
  for (const item of catalog.items) {
    const tokens = item.name
      .toLowerCase()
      .split(/[\s()·\-_/]+/)
      .filter((t) => t.length >= 2);
    let score = normalized.includes(item.name.toLowerCase()) ? 100 : 0;
    for (const token of tokens) {
      if (normalized.includes(token)) {
        score += token.length;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { item, score };
    }
  }
  return best?.item ?? null;
}

function findRecentItemFromHistory(
  history: readonly ChatMessageDto[],
  catalog: TenantCatalogSnapshot,
): ItemDto | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const msg = history[i];
    if (!msg) continue;
    const idMatches = msg.content.match(/\bITEM-[A-Z0-9-]+\b/gi);
    if (idMatches && idMatches.length > 0) {
      const lastId = idMatches[idMatches.length - 1]!.toUpperCase();
      const found = catalog.items.find((item) => item.id.toUpperCase() === lastId);
      if (found) return found;
    }
    const byName = findItemInText(msg.content, catalog);
    if (byName) return byName;
  }
  return null;
}

function hasBackReference(text: string): boolean {
  return /(그거|그것|그걸|방금|아까|해당\s*품목|위\s*품목|부족한\s*거|제일\s*적은|가장\s*적은)/.test(text);
}

function resolveExplicitOrContextualItemId(
  text: string,
  kv: Record<string, string>,
  history: readonly ChatMessageDto[],
  catalog: TenantCatalogSnapshot,
): string | null {
  if (kv.item_id) return kv.item_id.toUpperCase();

  const explicitId = text.match(/\bITEM-[A-Z0-9-]+\b/i);
  if (explicitId) return explicitId[0].toUpperCase();

  const matchedByName = findItemInText(text, catalog);
  if (matchedByName) return matchedByName.id;

  if (/부족|제일\s*적은|가장\s*적은|최소/.test(text) && catalog.items.length > 0) {
    const sorted = [...catalog.items].sort((a, b) => a.stock - b.stock);
    if (sorted[0]) return sorted[0].id;
  }

  if (hasBackReference(text)) {
    const fromHistory = findRecentItemFromHistory(history, catalog);
    if (fromHistory) return fromHistory.id;
  }

  return null;
}

function resolveExplicitOrContextualOrderId(
  text: string,
  kv: Record<string, string>,
  history: readonly ChatMessageDto[],
): string | null {
  if (kv.order_id) return kv.order_id.toUpperCase();

  const explicit = text.match(/\bORD-[A-Z0-9-]+\b/i);
  if (explicit) return explicit[0].toUpperCase();

  if (hasBackReference(text) || /방금\s*주문|아까\s*주문|최근\s*주문/.test(text)) {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const msg = history[i];
      if (!msg) continue;
      const matches = msg.content.match(/\bORD-[A-Z0-9-]+\b/gi);
      if (matches && matches.length > 0) {
        return matches[matches.length - 1]!.toUpperCase();
      }
    }
  }

  return null;
}

function extractExplicitQuantity(text: string, kv: Record<string, string>): number | null {
  if (kv.qty !== undefined && !Number.isNaN(Number(kv.qty))) {
    return Math.max(1, Number(kv.qty));
  }
  const m =
    text.match(/(?:qty|수량)\s*[=:]?\s*(\d+)/i) ??
    text.match(/(\d+)\s*(?:개|건|박스|ea)/i);
  return m && m[1] ? Math.max(1, Number(m[1])) : null;
}

function extractExplicitStockUpdate(
  text: string,
  kv: Record<string, string>,
): { stock?: number; delta?: number } | null {
  if (kv.delta !== undefined && !Number.isNaN(Number(kv.delta))) {
    return { delta: Number(kv.delta) };
  }
  if (kv.stock !== undefined && !Number.isNaN(Number(kv.stock))) {
    return { stock: Math.max(0, Number(kv.stock)) };
  }

  const explicitSigned = text.match(/([+-]\d+)\s*(?:개)?/);
  if (explicitSigned && explicitSigned[1]) {
    return { delta: Number(explicitSigned[1]) };
  }

  const numMatch =
    text.match(/(?:stock|재고|수량)\s*[=:]?\s*(\d+)/i) ??
    text.match(/(\d+)\s*(?:개|박스)/i) ??
    text.match(/(\d+)(?:으로|로)\s*(?:맞춰|변경|수정|설정)/);
  if (!numMatch || !numMatch[1]) {
    return null;
  }

  const amount = Number(numMatch[1]);
  if (
    /추가|입고|늘려|증가|더해|보충|채워/.test(text) &&
    !/(?:으로|로)\s*(?:맞춰|변경|수정|설정)/.test(text)
  ) {
    return { delta: amount };
  }
  if (
    /출고|차감|줄여|감소|빼/.test(text) &&
    !/(?:으로|로)\s*(?:맞춰|변경|수정|설정)/.test(text)
  ) {
    return { delta: -amount };
  }
  return { stock: Math.max(0, amount) };
}

function parseExplicitCreateItem(
  text: string,
  kv: Record<string, string>,
): { name?: string; stock?: number; price?: number } {
  const priceMatch =
    text.match(/(?:단가|가격|price)\s*[=:]?\s*(\d[\d,]*)/i) ?? text.match(/(\d[\d,]*)\s*원/);
  const stockMatch =
    text.match(/(?:재고|수량|stock)\s*[=:]?\s*(\d+)/i) ?? text.match(/(\d+)\s*개/);

  const price = kv.price
    ? Number(kv.price)
    : priceMatch && priceMatch[1]
      ? Number(priceMatch[1].replaceAll(',', ''))
      : undefined;
  const stock = kv.stock
    ? Number(kv.stock)
    : stockMatch && stockMatch[1]
      ? Number(stockMatch[1])
      : undefined;

  let name = kv.name?.trim() || '';
  if (!name) {
    const quoted = text.match(/["'「]([^"'」]+)["'」]/);
    if (quoted && quoted[1]) {
      name = quoted[1].trim();
    } else {
      name = text
        .replace(/^\/create_item\s*/i, '')
        .replace(/(?:재고|수량|stock|단가|가격|price)\s*[=:]?\s*\d[\d,]*\s*(?:개|원)?/gi, '')
        .replace(/\d[\d,]*\s*(?:개|원)/g, '')
        .replace(
          /(?:새\s*품목|신규\s*품목|품목|상품|제품|등록|추가|생성|해줘|해주세요|만들어줘|넣어줘|하나)/g,
          '',
        )
        .replace(/\s+/g, ' ')
        .trim();
    }
  }

  return {
    ...(name ? { name } : {}),
    ...(stock !== undefined ? { stock: Math.max(0, stock) } : {}),
    ...(price !== undefined ? { price: Math.max(0, price) } : {}),
  };
}

function extractOrderStatus(text: string, kv: Record<string, string>): OrderStatus | undefined {
  const raw = (kv.status || text).toLowerCase();
  if (/cancel|취소/.test(raw)) return 'cancelled';
  if (/pending|대기|보류/.test(raw)) return 'pending';
  if (/confirm|확정|승인/.test(raw)) return 'confirmed';
  return undefined;
}

function formatCapabilityCatalog(input: LlmPlanInput): string {
  const allowedSet = new Set<string>(input.allowedTools.map((t) => t.name));
  const allRules = Object.values(TOOL_POLICY_TABLE);

  const allowedRows = allRules
    .filter((r) => allowedSet.has(r.tool))
    .map((r) => {
      const req = r.inputSchema.required?.length
        ? r.inputSchema.required.map((k) => `\`${k}\``).join(', ')
        : '선택 입력';
      return `| \`${r.slashCommand}\` | ${r.summary} | ${req} |`;
    });

  const restrictedRules = allRules.filter((r) => !allowedSet.has(r.tool));
  const restrictedBlock =
    restrictedRules.length > 0
      ? [
          '',
          `#### 상위 권한이 필요한 MCP 도구 (현재 역할: **${input.claims.role}**)`,
          ...restrictedRules.map(
            (r) => `- \`${r.slashCommand}\`: ${r.summary} (허용 역할: ${r.allowedRoles.join(', ')})`,
          ),
        ]
      : [];

  return [
    `### 사용 가능한 MCP 도구 목록 (역할: **${input.claims.role}**)`,
    '',
    '| 명령어 | 기능 설명 | 필수 정보 |',
    '| --- | --- | --- |',
    ...allowedRows,
    ...restrictedBlock,
    '',
    '#### 보안 정책상 AI 미제공 기능',
    '- **품목 삭제·주문 삭제**: 에이전트에서는 차단되며, 화면의 삭제 버튼으로만 실행할 수 있습니다.',
    '',
    '> 입력창에 `/`를 입력하면 현재 권한으로 쓸 수 있는 도구 목록을 바로 선택할 수 있습니다. MCP에 없는 일반 질문도 자유롭게 물어보세요.',
  ].join('\n');
}

function formatHowToGuide(text: string, input: LlmPlanInput): string | null {
  const sampleItem = input.catalog.items[0];
  const sampleOrder = input.catalog.orders[0];

  if (/주문/.test(text) && /(추가|생성|등록|접수|만들|넣|발주)/.test(text)) {
    const sampleList = input.catalog.items
      .slice(0, 3)
      .map((i) => `- \`${i.id}\` ${i.name} (재고 ${i.stock}개)`)
      .join('\n');
    return [
      '### 새 주문을 추가할 때 필요한 정보',
      '아래 두 가지 정보를 알려주시면 주문을 접수할 수 있습니다.',
      '1. **주문 품목**: 품목 코드(예: `ITEM-A1`) 또는 품목명(예: `무선 바코드 스캐너`)',
      '2. **주문 수량**: 1개 이상의 숫자 (예: `2개`)',
      '',
      '#### 현재 선택 가능한 품목 예시',
      sampleList || '- 등록된 품목이 없습니다.',
      '',
      '#### 입력 예시',
      `- 자연어: \`"${sampleItem ? sampleItem.name : '토스 포스 단말기 Mini'} 2개 주문해줘"\``,
      `- 명령어: \`/create_order item_id=${sampleItem?.id ?? 'ITEM-A1'} qty=2\``,
      '',
      '> 품목과 수량을 아직 정하지 않으셨다면 **`"주문 추가해줘"`**라고 말씀해 주세요. 선택 카드를 띄워 바로 고르실 수 있게 안내해 드립니다.',
    ].join('\n');
  }

  if (/재고/.test(text) && /(수정|변경|입고|출고|조정|늘려|줄여)/.test(text)) {
    return [
      '### 재고를 수정할 때 필요한 정보 (`admin` 전용)',
      '1. **대상 품목**: 품목 코드 또는 품목명',
      '2. **변경 방식과 수량**: 절대 수량(예: `50개로 맞춰줘`) 또는 증감 입고·출고(예: `15개 추가 입고해줘`)',
      '',
      '#### 입력 예시',
      `- \`"${sampleItem ? sampleItem.name : 'ITEM-A1'} 재고 15개 추가 입고해줘"\``,
      `- \`/update_item_stock item_id=${sampleItem?.id ?? 'ITEM-A1'} delta=+15\``,
      '',
      '> **`"재고 수정해줘"`**라고 입력하시면 품목과 입고·출고 방식을 고르는 확인 카드를 열어 드립니다.',
    ].join('\n');
  }

  if (/(품목|상품|제품)/.test(text) && /(등록|추가|생성|만들)/.test(text)) {
    return [
      '### 신규 품목을 등록할 때 필요한 정보 (`admin` 전용)',
      '1. **품목명**: 등록할 상품 이름 (예: `NFC 결제 리더기`)',
      '2. **초기 재고**: 0개 이상의 정수 (예: `20개`)',
      '3. **단가**: 원 단위 금액 (예: `85000원`)',
      '',
      '#### 입력 예시',
      '- `"새 품목 NFC 결제 리더기 등록해줘 재고 20개 단가 85000원"`',
      '- `/create_item name="NFC 결제 리더기" stock=20 price=85000`',
      '',
      '> **`"새 품목 등록해줘"`**라고만 입력하셔도 입력 카드를 띄워 단계별로 확인해 드립니다.',
    ].join('\n');
  }

  if (/주문/.test(text) && /(취소|상태|확정|변경)/.test(text)) {
    return [
      '### 주문 상태를 변경하거나 취소할 때 필요한 정보',
      '1. **주문번호**: 변경할 주문 코드 (예: `' + (sampleOrder?.id ?? 'ORD-A101') + '`)',
      '2. **변경할 상태**: `확정(confirmed)`, `대기(pending)`, `취소(cancelled)` 중 선택',
      '',
      '> 취소로 변경하면 차감되었던 품목 재고가 자동으로 복구됩니다. **`"주문 상태 변경해줘"`**라고 말씀하시면 주문 선택 카드를 띄워 드립니다.',
    ].join('\n');
  }

  return null;
}

function answerGeneralQuestion(text: string, input: LlmPlanInput): string {
  if (/^(안녕|하이|헬로|반가워|안녕하세요|hello|hi)/i.test(text)) {
    return [
      `안녕하세요! 현재 **${input.claims.tenant_id}** 워크스페이스(**${input.claims.role}** 권한)에 연결된 AI 어시스턴트입니다.`,
      '- 재고·주문 조회나 업무 실행이 필요하면 자연어로 요청하시거나 입력창에 `/`를 입력해 보세요.',
      '- ERP 운영 지식이나 일반 질문에도 답변해 드릴 수 있습니다.',
    ].join('\n');
  }

  if (/(고마워|감사|땡큐|thanks|thank you)/i.test(text)) {
    return '도움이 되어 기쁩니다! 추가로 확인하거나 처리할 업무가 있으면 언제든 말씀해 주세요.';
  }

  if (/(안전\s*재고|발주점|rop|재고\s*회전율|abc\s*분석|재고\s*관리\s*팁)/i.test(text)) {
    return [
      '### 재고 관리 기본 공식 안내',
      '1. **안전 재고 (Safety Stock)**: `(최대 일일 출고량 × 최대 리드타임) - (평균 일일 출고량 × 평균 리드타임)`',
      '2. **발주점 (ROP)**: `(평균 일일 출고량 × 평균 리드타임) + 안전 재고`',
      '3. **재고 회전율**: `기간 매출원가(또는 출고 수량) ÷ 평균 재고`',
      '',
      '> 현재 회사에서 재고가 10개 이하인 품목이 궁금하시면 `"재고 부족한 품목 보여줘"`라고 물어보실 수 있습니다.',
    ].join('\n');
  }

  if (/(날씨|기온|미세먼지|뉴스|주가|환율|택배\s*배송|송장|세금계산서|이메일\s*발송)/.test(text)) {
    return [
      '### 연결된 MCP 범위 밖의 요청 안내',
      `요청하신 **"${text}"** 항목은 현재 연결된 미니 ERP MCP 도구에 포함되어 있지 않아 실시간 외부 데이터를 직접 조회하거나 실행할 수 없습니다.`,
      '',
      '#### 현재 AI 어시스턴트가 직접 처리할 수 있는 업무',
      '- **품목·재고**: 목록 조회, 부족 품목 필터, 재고 요약 리포트, 신규 등록(`admin`), 재고 입출고 수정(`admin`)',
      '- **주문 관리**: 주문 내역 조회, 새 주문 접수(`staff`/`admin`), 주문 상태 변경 및 취소 재고 복구(`staff`/`admin`)',
      '',
      '> 전체 MCP 도구 목록을 보려면 **`"MCP 툴 목록 알려줘"`**라고 묻거나 입력창에 `/`를 입력해 보세요.',
    ].join('\n');
  }

  return [
    `말씀하신 **"${text}"** 내용은 ERP MCP 도구를 직접 실행하지 않고 일반 안내로 답변드릴 수 있는 질문입니다.`,
    '- ERP 데이터를 조회하거나 변경하려면 구체적인 업무 요청(예: `"재고 현황 요약해줘"`, `"주문 추가해줘"`)을 입력해 주세요.',
    '- 연결된 전체 도구와 권한을 확인하려면 **`"MCP 툴 뭐 있어?"`**라고 물어보거나 입력창에 `/`를 입력해 보세요.',
  ].join('\n');
}

function formatItems(items: ItemDto[], lowStockOnly = false): string {
  if (items.length === 0) {
    return lowStockOnly
      ? '현재 재고가 부족한 품목(10개 이하)이 없습니다.'
      : '조건에 일치하는 품목이 없습니다.';
  }
  const heading = lowStockOnly
    ? `### 재고 부족 주의 품목 (${items.length}건)`
    : `### 현재 회사 품목 목록 (${items.length}건)`;
  const rows = items.map(
    (item) =>
      `| \`${item.id}\` | ${item.name} | **${item.stock}개** | ${item.price.toLocaleString('ko-KR')}원 |`,
  );
  return [
    heading,
    '',
    '| 코드 | 품목명 | 재고 | 단가 |',
    '| --- | --- | --- | --- |',
    ...rows,
    '',
    '> 이어서 `"그거 15개 추가 입고해줘"` 또는 `"2개 주문해줘"`처럼 후속 요청을 보낼 수 있습니다.',
  ].join('\n');
}

function formatOrders(orders: OrderDto[]): string {
  if (orders.length === 0) {
    return '조회된 주문 내역이 없습니다.';
  }
  const statusMap: Record<OrderStatus, string> = {
    confirmed: '확정',
    pending: '대기',
    cancelled: '취소',
  };
  const rows = orders.map(
    (o) =>
      `| \`${o.id}\` | ${o.item_name ?? o.item_id} | **${o.qty}개** | ${statusMap[o.status]} |`,
  );
  return [
    `### 주문 내역 (${orders.length}건)`,
    '',
    '| 주문번호 | 품목 | 수량 | 상태 |',
    '| --- | --- | --- | --- |',
    ...rows,
  ].join('\n');
}

function formatSummary(summary: InventorySummaryDto): string {
  const lowLines =
    summary.low_stock_items.length > 0
      ? summary.low_stock_items.map((i) => `- \`${i.id}\` ${i.name}: **${i.stock}개**`).join('\n')
      : '- 없음 (모든 품목 재고 양호)';
  return [
    '### 재고·주문 현황 요약',
    `- **관리 품목**: ${summary.item_count}종`,
    `- **총 보유 재고**: **${summary.total_stock.toLocaleString('ko-KR')}개**`,
    `- **총 재고 자산**: 약 **${Math.round(summary.total_asset_value / 10000).toLocaleString('ko-KR')}만원**`,
    `- **주문 현황**: 전체 ${summary.order_counts.total}건 (확정 ${summary.order_counts.confirmed} · 대기 ${summary.order_counts.pending} · 취소 ${summary.order_counts.cancelled})`,
    '',
    `#### 재고 부족 주의 (${summary.low_stock_threshold}개 이하)`,
    lowLines,
  ].join('\n');
}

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

    // 1. Explicit slash commands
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
      const denied = requireAllowed('update_order_status', '담당자(staff) 또는 관리자(admin)');
      if (denied) return denied;
      const orderId = resolveExplicitOrContextualOrderId(trimmed, kv, input.history);
      const status = extractOrderStatus(trimmed, kv);
      if (!orderId || !status) {
        return {
          kind: 'ask_user',
          leadText: '주문 상태를 변경하기 전에 대상 주문과 변경할 상태를 확인해 주세요.',
          question: buildUpdateOrderStatusQuestion(input.catalog, {
            order_id: orderId ?? undefined,
            status,
          }),
        };
      }
      return {
        kind: 'tool_call',
        tool: 'update_order_status',
        args: { order_id: orderId, status },
      };
    }
    if (lower.startsWith('/create_item')) {
      const denied = requireAllowed('create_item', '관리자(admin)');
      if (denied) return denied;
      const parsed = parseExplicitCreateItem(trimmed, kv);
      if (!parsed.name || parsed.stock === undefined || parsed.price === undefined) {
        return {
          kind: 'ask_user',
          leadText: '신규 품목을 등록하기 전에 빠진 정보를 입력해 주세요.',
          question: buildCreateItemQuestion(parsed),
        };
      }
      return { kind: 'tool_call', tool: 'create_item', args: parsed };
    }
    if (lower.startsWith('/update_item_stock')) {
      const denied = requireAllowed('update_item_stock', '관리자(admin)');
      if (denied) return denied;
      const itemId = resolveExplicitOrContextualItemId(trimmed, kv, input.history, input.catalog);
      const patch = extractExplicitStockUpdate(trimmed, kv);
      if (!itemId || !patch) {
        return {
          kind: 'ask_user',
          leadText: '재고를 수정하기 전에 대상 품목과 수량을 확인해 주세요.',
          question: buildUpdateStockQuestion(input.catalog, {
            item_id: itemId ?? undefined,
          }),
        };
      }
      return {
        kind: 'tool_call',
        tool: 'update_item_stock',
        args: { item_id: itemId, ...patch },
      };
    }
    if (lower.startsWith('/create_order')) {
      const denied = requireAllowed('create_order', '담당자(staff) 또는 관리자(admin)');
      if (denied) return denied;
      const itemId = resolveExplicitOrContextualItemId(trimmed, kv, input.history, input.catalog);
      const qty = extractExplicitQuantity(trimmed, kv);
      if (!itemId || qty === null) {
        return {
          kind: 'ask_user',
          leadText: '주문을 접수하기 전에 품목과 수량을 확인해 주세요.',
          question: buildCreateOrderQuestion(input.catalog, {
            item_id: itemId ?? undefined,
            qty: qty ?? undefined,
          }),
        };
      }
      return { kind: 'tool_call', tool: 'create_order', args: { item_id: itemId, qty } };
    }

    // 2. MCP capability & tool-list questions
    if (
      /(mcp|툴|도구|명령어|기능).*(목록|리스트|뭐|무엇|어떤|알려|보여|종류|있어|있나|가능)|도움말|\bhelp\b|뭘\s*할\s*수\s*있/i.test(
        trimmed,
      )
    ) {
      return { kind: 'direct_answer', text: formatCapabilityCatalog(input) };
    }

    // 3. How-to / required-info questions MUST NOT trigger mutating tools
    if (isInformationalQuestion(trimmed)) {
      const howTo = formatHowToGuide(trimmed, input);
      if (howTo) {
        return { kind: 'direct_answer', text: howTo };
      }
    }

    // 4. Read-only ERP analytics & listings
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

    // 5. Write intents: elicit missing params with AskUserQuestion instead of guessing
    if (
      (/ORD-[A-Z0-9-]+/i.test(trimmed) || /주문/.test(trimmed)) &&
      /(취소|확정|승인|대기|보류|상태\s*변경)/.test(trimmed) &&
      !/(보여|조회|목록|내역|리스트)/.test(trimmed)
    ) {
      const denied = requireAllowed('update_order_status', '담당자(staff) 또는 관리자(admin)');
      if (denied) return denied;
      const orderId = resolveExplicitOrContextualOrderId(trimmed, kv, input.history);
      const status = extractOrderStatus(trimmed, kv);
      if (!orderId || !status) {
        return {
          kind: 'ask_user',
          leadText: '상태를 변경할 주문과 목표 상태를 아래에서 확정해 주세요.',
          question: buildUpdateOrderStatusQuestion(input.catalog, {
            order_id: orderId ?? undefined,
            status,
          }),
        };
      }
      return {
        kind: 'tool_call',
        tool: 'update_order_status',
        args: { order_id: orderId, status },
      };
    }

    if (/(품목|상품|제품).*(등록|추가|생성|신규|만들)|신제품\s*등록|새\s*품목/.test(trimmed)) {
      const denied = requireAllowed('create_item', '관리자(admin)');
      if (denied) return denied;
      const parsed = parseExplicitCreateItem(trimmed, kv);
      if (!parsed.name || parsed.stock === undefined || parsed.price === undefined) {
        return {
          kind: 'ask_user',
          leadText: '새 품목을 등록하기 전에 품목명·초기 재고·단가를 확정해 주세요.',
          question: buildCreateItemQuestion(parsed),
        };
      }
      return { kind: 'tool_call', tool: 'create_item', args: parsed };
    }

    if (
      /(재고.*(수정|변경|업데이트|입고|출고|추가|늘려|줄여|채워|맞춰|조정|보충|차감))|(입고|출고|보충|채워)(?:해|하|해줘|시켜)/.test(
        trimmed,
      )
    ) {
      const denied = requireAllowed('update_item_stock', '관리자(admin)');
      if (denied) return denied;
      const itemId = resolveExplicitOrContextualItemId(trimmed, kv, input.history, input.catalog);
      const patch = extractExplicitStockUpdate(trimmed, kv);
      if (!itemId || !patch) {
        return {
          kind: 'ask_user',
          leadText: '재고 변경을 진행하기 전에 품목과 수량을 확정해 주세요.',
          question: buildUpdateStockQuestion(input.catalog, {
            item_id: itemId ?? undefined,
          }),
        };
      }
      return {
        kind: 'tool_call',
        tool: 'update_item_stock',
        args: { item_id: itemId, ...patch },
      };
    }

    if (
      /(주문|발주).*(생성|등록|접수|넣어|추가|해줘|할게|부탁|진행|하고\s*싶)|\d+\s*개\s*(?:주문|발주)/.test(
        trimmed,
      )
    ) {
      const denied = requireAllowed('create_order', '담당자(staff) 또는 관리자(admin)');
      if (denied) return denied;
      const itemId = resolveExplicitOrContextualItemId(trimmed, kv, input.history, input.catalog);
      const qty = extractExplicitQuantity(trimmed, kv);
      if (!itemId || qty === null) {
        return {
          kind: 'ask_user',
          leadText: '주문을 접수하기 전에 아래 항목에서 품목과 수량을 확정해 주세요.',
          question: buildCreateOrderQuestion(input.catalog, {
            item_id: itemId ?? undefined,
            qty: qty ?? undefined,
          }),
        };
      }
      return { kind: 'tool_call', tool: 'create_order', args: { item_id: itemId, qty } };
    }

    // 6. Read-only item queries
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

    // 7. General / out-of-MCP Q&A
    return { kind: 'direct_answer', text: answerGeneralQuestion(trimmed, input) };
  }

  async *streamResponse(input: LlmStreamInput): AsyncGenerator<string> {
    const fullText = this.buildFinalText(input);
    const chunkSize = 10;
    for (let i = 0; i < fullText.length; i += chunkSize) {
      yield fullText.slice(i, i + chunkSize);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  private buildFinalText(input: LlmStreamInput): string {
    if (input.directText) {
      return input.directText;
    }
    const exec = input.toolExecution;
    if (!exec) {
      return '요청을 처리했습니다.';
    }
    if (!exec.ok) {
      return exec.error || `툴(\`${exec.tool}\`) 실행 중 오류가 발생했습니다.`;
    }

    switch (exec.tool) {
      case 'list_items':
        return formatItems(
          Array.isArray(exec.data) ? (exec.data as ItemDto[]) : [],
          Boolean(exec.args.low_stock_only),
        );
      case 'list_orders':
        return formatOrders(Array.isArray(exec.data) ? (exec.data as OrderDto[]) : []);
      case 'get_inventory_summary':
        return formatSummary(exec.data as InventorySummaryDto);
      case 'create_order': {
        const order = exec.data as OrderDto;
        return [
          '### 새 주문 접수 완료',
          `- **주문번호**: \`${order.id}\``,
          `- **품목**: \`${order.item_id}\`${order.item_name ? ` (${order.item_name})` : ''}`,
          `- **수량**: **${order.qty}개**`,
          `- **상태**: ${order.status}`,
        ].join('\n');
      }
      case 'update_order_status': {
        const order = exec.data as OrderDto;
        const note =
          order.status === 'cancelled' ? '\n> 취소된 주문 수량만큼 품목 재고가 자동 복구되었습니다.' : '';
        return [
          '### 주문 상태 변경 완료',
          `- **주문번호**: \`${order.id}\``,
          `- **품목**: ${order.item_name ?? order.item_id} × ${order.qty}개`,
          `- **변경된 상태**: **${order.status}**`,
          note,
        ]
          .filter(Boolean)
          .join('\n');
      }
      case 'create_item': {
        const item = exec.data as ItemDto;
        return [
          '### 신규 품목 등록 완료',
          `- **품목코드**: \`${item.id}\``,
          `- **품목명**: ${item.name}`,
          `- **초기 재고**: **${item.stock}개**`,
          `- **단가**: ${item.price.toLocaleString('ko-KR')}원`,
        ].join('\n');
      }
      case 'update_item_stock': {
        const item = exec.data as ItemDto;
        return [
          '### 재고 수정 완료',
          `- **품목**: ${item.name} (\`${item.id}\`)`,
          `- **변경된 재고**: **${item.stock}개**`,
        ].join('\n');
      }
      default:
        return `${exec.tool} 실행 결과:\n\`\`\`json\n${JSON.stringify(exec.data, null, 2)}\n\`\`\``;
    }
  }
}
