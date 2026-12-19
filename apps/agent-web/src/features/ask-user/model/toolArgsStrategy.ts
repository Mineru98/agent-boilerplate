import type { AskUserQuestionPayload } from '@repo/shared-types';

export interface ResolvedToolArgs {
  args: Record<string, unknown>;
  summary: string;
}

type ToolArgsBuilder = (values: Record<string, string>) => ResolvedToolArgs;

const TOOL_ARGS_STRATEGIES: Record<string, ToolArgsBuilder> = {
  create_order(values) {
    const itemId = values.item_id ?? '';
    const qty = Math.max(1, Number(values.qty || 1));
    return {
      args: { item_id: itemId, qty },
      summary: `품목 ${itemId} × ${qty}개 주문 확정`,
    };
  },

  update_item_stock(values) {
    const itemId = values.item_id ?? '';
    const mode = values.mode ?? 'delta_add';
    const amount = Math.max(0, Number(values.amount || 0));

    if (mode === 'delta_add') {
      return {
        args: { item_id: itemId, delta: amount },
        summary: `품목 ${itemId} +${amount}개 추가 입고 확정`,
      };
    }
    if (mode === 'delta_sub') {
      return {
        args: { item_id: itemId, delta: -amount },
        summary: `품목 ${itemId} -${amount}개 출고 차감 확정`,
      };
    }
    return {
      args: { item_id: itemId, stock: amount },
      summary: `품목 ${itemId} 재고 ${amount}개 직접 지정 확정`,
    };
  },

  update_order_status(values) {
    const orderId = values.order_id ?? '';
    const status = values.status ?? 'cancelled';
    return {
      args: { order_id: orderId, status },
      summary: `주문 ${orderId} 상태 → ${status} 변경 확정`,
    };
  },

  create_item(values) {
    const name = (values.name ?? '').trim();
    const stock = Math.max(0, Number(values.stock || 0));
    const price = Math.max(0, Number(values.price || 0));
    return {
      args: { name, stock, price },
      summary: `신규 품목 "${name}" (재고 ${stock}개, ${price.toLocaleString('ko-KR')}원) 등록 확정`,
    };
  },
};

export function resolveAskUserToolArgs(
  question: AskUserQuestionPayload,
  values: Record<string, string>,
): ResolvedToolArgs {
  const strategy = TOOL_ARGS_STRATEGIES[question.targetTool];
  if (strategy) {
    return strategy(values);
  }
  return { args: { ...values }, summary: JSON.stringify(values) };
}
