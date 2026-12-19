import type { A2uiActionPayload } from '@repo/shared-types';

export type ResolvedA2uiAction =
  | {
      kind: 'tool_call';
      tool: string;
      args: Record<string, unknown>;
      summaryText: string;
    }
  | {
      kind: 'prompt_message';
      message: string;
    }
  | {
      kind: 'cancelled';
      message: string;
    };

function readFormValues(action: A2uiActionPayload): Record<string, string> {
  const form = action.dataModel?.form;
  if (typeof form !== 'object' || form === null || Array.isArray(form)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(form as Record<string, unknown>)) {
    result[key] = val === undefined || val === null ? '' : String(val);
  }
  return result;
}

function normalizeFormToolCall(
  targetTool: string,
  values: Record<string, string>,
): { args: Record<string, unknown>; summaryText: string } {
  if (targetTool === 'create_order') {
    const itemId = values.item_id ?? '';
    const qty = Math.max(1, Number(values.qty || 1));
    return {
      args: { item_id: itemId, qty },
      summaryText: `품목 ${itemId} × ${qty}개 주문 확정`,
    };
  }

  if (targetTool === 'update_item_stock') {
    const itemId = values.item_id ?? '';
    const mode = values.mode ?? 'delta_add';
    const amount = Math.max(0, Number(values.amount || 0));
    if (mode === 'delta_add') {
      return {
        args: { item_id: itemId, delta: amount },
        summaryText: `품목 ${itemId} +${amount}개 추가 입고 확정`,
      };
    }
    if (mode === 'delta_sub') {
      return {
        args: { item_id: itemId, delta: -amount },
        summaryText: `품목 ${itemId} -${amount}개 출고 차감 확정`,
      };
    }
    return {
      args: { item_id: itemId, stock: amount },
      summaryText: `품목 ${itemId} 재고 ${amount}개 직접 지정 확정`,
    };
  }

  if (targetTool === 'update_order_status') {
    const orderId = values.order_id ?? '';
    const status = values.status ?? 'cancelled';
    return {
      args: { order_id: orderId, status },
      summaryText: `주문 ${orderId} 상태 → ${status} 변경 확정`,
    };
  }

  if (targetTool === 'create_item') {
    const name = (values.name ?? '').trim();
    const stock = Math.max(0, Number(values.stock || 0));
    const price = Math.max(0, Number(values.price || 0));
    return {
      args: { name, stock, price },
      summaryText: `신규 품목 "${name}" (재고 ${stock}개, ${price.toLocaleString('ko-KR')}원) 등록 확정`,
    };
  }

  return {
    args: { ...values },
    summaryText: JSON.stringify(values),
  };
}

export function resolveA2uiAction(action: A2uiActionPayload): ResolvedA2uiAction {
  if (action.actionName === 'cancel_surface') {
    return {
      kind: 'cancelled',
      message: '요청을 취소했습니다. 아무 작업도 실행되지 않았습니다.',
    };
  }

  if (action.actionName === 'prompt_message') {
    const message =
      typeof action.context?.message === 'string' && action.context.message.trim()
        ? action.context.message.trim()
        : action.summaryText ?? '';
    return { kind: 'prompt_message', message };
  }

  if (action.actionName === 'quick_tool' && action.targetTool) {
    return {
      kind: 'tool_call',
      tool: action.targetTool,
      args: { ...(action.context ?? {}) },
      summaryText: action.summaryText ?? `/${action.targetTool} 실행`,
    };
  }

  if (action.actionName === 'submit_tool' && action.targetTool) {
    const formValues = readFormValues(action);
    const normalized = normalizeFormToolCall(action.targetTool, formValues);
    return {
      kind: 'tool_call',
      tool: action.targetTool,
      args: normalized.args,
      summaryText: action.summaryText ?? normalized.summaryText,
    };
  }

  return {
    kind: 'cancelled',
    message: '지원하지 않는 UI 액션입니다.',
  };
}
