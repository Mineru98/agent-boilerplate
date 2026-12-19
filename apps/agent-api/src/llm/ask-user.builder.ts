import type { AskUserQuestionPayload } from '@repo/shared-types';
import { randomUUID } from 'node:crypto';
import type { TenantCatalogSnapshot } from './llm-provider.interface';

const HOW_TO_PATTERNS = [
  /하려면/,
  /어떻게\s*(해|하|쓰|사용|입력|진행|넣|등록|수정|취소)/,
  /어떤\s*(걸|것|정보|값|항목|필드|파라미터)/,
  /(뭘|무엇을|뭐를|뭐가|뭐)\s*(알려|입력|적어|보내|넣어|필요|줘야)/,
  /알려줘야/,
  /입력해야/,
  /필요한\s*(정보|값|항목|필드|것|파라미터)/,
  /방법\s*(알려|뭐|궁금|설명)/,
  /사용법/,
  /가능해\??$/,
  /할\s*수\s*있(어|나요|습니까)\??$/,
  /설명해\s*줘/,
];

export function isInformationalQuestion(text: string): boolean {
  const trimmed = text.trim();
  return HOW_TO_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function buildCreateOrderQuestion(
  catalog: TenantCatalogSnapshot,
  prefilled: { item_id?: string; qty?: number } = {},
): AskUserQuestionPayload {
  const itemOptions = catalog.items.map((item) => ({
    value: item.id,
    label: `${item.name} (${item.id})`,
    description: `재고 ${item.stock}개 · ${item.price.toLocaleString('ko-KR')}원`,
  }));

  return {
    questionId: `ask-${randomUUID().slice(0, 8)}`,
    targetTool: 'create_order',
    title: '새 주문을 접수할 정보를 선택해 주세요',
    description: '품목과 수량을 확정하면 주문을 접수하고 재고를 자동으로 차감합니다.',
    fields: [
      {
        id: 'item_id',
        label: '주문 품목',
        type: 'select',
        required: true,
        defaultValue: prefilled.item_id ?? itemOptions[0]?.value ?? '',
        options: itemOptions,
      },
      {
        id: 'qty',
        label: '주문 수량',
        type: 'number',
        required: true,
        placeholder: '수량 입력 (예: 2)',
        defaultValue: prefilled.qty ? String(prefilled.qty) : '1',
        quickValues: ['1', '2', '5', '10'],
      },
    ],
    prefilledArgs: prefilled,
    confirmLabel: '주문 접수하기',
  };
}

export function buildUpdateStockQuestion(
  catalog: TenantCatalogSnapshot,
  prefilled: { item_id?: string; mode?: string; amount?: number } = {},
): AskUserQuestionPayload {
  const itemOptions = catalog.items.map((item) => ({
    value: item.id,
    label: `${item.name} (${item.id})`,
    description: `현재 재고 ${item.stock}개`,
  }));

  return {
    questionId: `ask-${randomUUID().slice(0, 8)}`,
    targetTool: 'update_item_stock',
    title: '재고를 변경할 품목과 방식을 확인해 주세요',
    description: '품목과 입고·출고 또는 최종 재고 수량을 확정하면 즉시 반영합니다.',
    fields: [
      {
        id: 'item_id',
        label: '대상 품목',
        type: 'select',
        required: true,
        defaultValue: prefilled.item_id ?? itemOptions[0]?.value ?? '',
        options: itemOptions,
      },
      {
        id: 'mode',
        label: '변경 방식',
        type: 'select',
        required: true,
        defaultValue: prefilled.mode ?? 'delta_add',
        options: [
          { value: 'delta_add', label: '추가 입고 (+)', description: '현재 재고에 수량을 더합니다' },
          { value: 'delta_sub', label: '출고 차감 (-)', description: '현재 재고에서 수량을 뺍니다' },
          { value: 'absolute', label: '수량 직접 지정', description: '입력한 수량으로 재고를 설정합니다' },
        ],
      },
      {
        id: 'amount',
        label: '수량',
        type: 'number',
        required: true,
        placeholder: '수량 입력 (예: 10)',
        defaultValue: prefilled.amount !== undefined ? String(prefilled.amount) : '10',
        quickValues: ['5', '10', '20', '50'],
      },
    ],
    prefilledArgs: prefilled,
    confirmLabel: '재고 변경 적용',
  };
}

export function buildUpdateOrderStatusQuestion(
  catalog: TenantCatalogSnapshot,
  prefilled: { order_id?: string; status?: string } = {},
): AskUserQuestionPayload {
  const orderOptions = catalog.orders.map((order) => ({
    value: order.id,
    label: `${order.id} · ${order.item_name ?? order.item_id}`,
    description: `${order.qty}개 · 현재 상태 ${order.status}`,
  }));

  return {
    questionId: `ask-${randomUUID().slice(0, 8)}`,
    targetTool: 'update_order_status',
    title: '상태를 변경할 주문을 선택해 주세요',
    description: '취소로 변경하면 차감되었던 품목 재고가 자동으로 복구됩니다.',
    fields: [
      {
        id: 'order_id',
        label: '대상 주문',
        type: 'select',
        required: true,
        defaultValue: prefilled.order_id ?? orderOptions[0]?.value ?? '',
        options: orderOptions,
      },
      {
        id: 'status',
        label: '변경할 상태',
        type: 'select',
        required: true,
        defaultValue: prefilled.status ?? 'cancelled',
        options: [
          { value: 'confirmed', label: '확정 (confirmed)', description: '주문을 확정 상태로 유지합니다' },
          { value: 'pending', label: '대기 (pending)', description: '처리 대기 상태로 표시합니다' },
          { value: 'cancelled', label: '취소 (cancelled)', description: '주문을 취소하고 재고를 복구합니다' },
        ],
      },
    ],
    prefilledArgs: prefilled,
    confirmLabel: '상태 변경 적용',
  };
}

export function buildCreateItemQuestion(
  prefilled: { name?: string; stock?: number; price?: number } = {},
): AskUserQuestionPayload {
  return {
    questionId: `ask-${randomUUID().slice(0, 8)}`,
    targetTool: 'create_item',
    title: '신규 품목 정보를 입력해 주세요',
    description: '품목명, 초기 재고, 단가를 확정하면 현재 회사 카탈로그에 바로 등록합니다.',
    fields: [
      {
        id: 'name',
        label: '품목명',
        type: 'text',
        required: true,
        placeholder: '예: NFC 결제 리더기',
        defaultValue: prefilled.name ?? '',
      },
      {
        id: 'stock',
        label: '초기 재고 수량',
        type: 'number',
        required: true,
        placeholder: '예: 20',
        defaultValue: prefilled.stock !== undefined ? String(prefilled.stock) : '15',
        quickValues: ['10', '20', '50', '100'],
      },
      {
        id: 'price',
        label: '단가 (원)',
        type: 'number',
        required: true,
        placeholder: '예: 85000',
        defaultValue: prefilled.price !== undefined ? String(prefilled.price) : '50000',
        quickValues: ['30000', '50000', '85000', '150000'],
      },
    ],
    prefilledArgs: prefilled,
    confirmLabel: '품목 등록하기',
  };
}
