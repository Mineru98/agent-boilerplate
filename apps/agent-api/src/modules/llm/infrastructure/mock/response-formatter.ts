import {
  TOOL_POLICY_TABLE,
  type InventorySummaryDto,
  type ItemDto,
  type OrderDto,
  type OrderStatus,
} from '@repo/shared-types';
import type { LlmPlanInput, LlmStreamInput } from '../../domain/llm-provider.port';

export function formatCapabilityCatalog(input: LlmPlanInput): string {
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

export function formatHowToGuide(text: string, input: LlmPlanInput): string | null {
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
      `1. **주문번호**: 변경할 주문 코드 (예: \`${sampleOrder?.id ?? 'ORD-A101'}\`)`,
      '2. **변경할 상태**: `확정(confirmed)`, `대기(pending)`, `취소(cancelled)` 중 선택',
      '',
      '> 취소로 변경하면 차감되었던 품목 재고가 자동으로 복구됩니다. **`"주문 상태 변경해줘"`**라고 말씀하시면 주문 선택 카드를 띄워 드립니다.',
    ].join('\n');
  }

  return null;
}

export function answerGeneralQuestion(text: string, input: LlmPlanInput): string {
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

export function formatMockStreamOutput(input: LlmStreamInput): string {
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
        order.status === 'cancelled'
          ? '\n> 취소된 주문 수량만큼 품목 재고가 자동 복구되었습니다.'
          : '';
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
