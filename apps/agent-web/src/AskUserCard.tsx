import type { AskUserQuestionPayload } from '@repo/shared-types';
import { Badge, Button } from '@repo/ui';
import { useState } from 'react';

export interface AskUserCardProps {
  question: AskUserQuestionPayload;
  status: 'pending' | 'confirmed' | 'cancelled';
  confirmedSummary?: string;
  disabled?: boolean;
  onConfirm: (args: Record<string, unknown>, summaryText: string) => void;
  onCancel: () => void;
}

function buildToolArgs(
  question: AskUserQuestionPayload,
  values: Record<string, string>,
): { args: Record<string, unknown>; summary: string } {
  if (question.targetTool === 'create_order') {
    const itemId = values.item_id ?? '';
    const qty = Math.max(1, Number(values.qty || 1));
    return {
      args: { item_id: itemId, qty },
      summary: `품목 ${itemId} × ${qty}개 주문 확정`,
    };
  }

  if (question.targetTool === 'update_item_stock') {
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
  }

  if (question.targetTool === 'update_order_status') {
    const orderId = values.order_id ?? '';
    const status = values.status ?? 'cancelled';
    return {
      args: { order_id: orderId, status },
      summary: `주문 ${orderId} 상태 → ${status} 변경 확정`,
    };
  }

  if (question.targetTool === 'create_item') {
    const name = (values.name ?? '').trim();
    const stock = Math.max(0, Number(values.stock || 0));
    const price = Math.max(0, Number(values.price || 0));
    return {
      args: { name, stock, price },
      summary: `신규 품목 "${name}" (재고 ${stock}개, ${price.toLocaleString('ko-KR')}원) 등록 확정`,
    };
  }

  return { args: { ...values }, summary: JSON.stringify(values) };
}

export function AskUserCard({
  question,
  status,
  confirmedSummary,
  disabled,
  onConfirm,
  onCancel,
}: AskUserCardProps) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const field of question.fields) {
      initial[field.id] = field.defaultValue ?? field.options?.[0]?.value ?? '';
    }
    return initial;
  });

  if (status === 'confirmed') {
    return (
      <div className="tds-ask-card tds-ask-card--resolved">
        <div className="tds-ask-card__head">
          <Badge tone="success">입력 확정됨</Badge>
          <span className="tds-caption">{question.title}</span>
        </div>
        {confirmedSummary ? <div className="tds-ask-card__summary">{confirmedSummary}</div> : null}
      </div>
    );
  }

  if (status === 'cancelled') {
    return (
      <div className="tds-ask-card tds-ask-card--resolved">
        <div className="tds-ask-card__head">
          <Badge tone="neutral">취소됨</Badge>
          <span className="tds-caption">작업을 실행하지 않고 취소했습니다.</span>
        </div>
      </div>
    );
  }

  const canSubmit = question.fields.every((f) => {
    if (!f.required) return true;
    return (values[f.id] ?? '').trim().length > 0;
  });

  return (
    <div className="tds-ask-card" data-testid="ask-user-card">
      <div className="tds-ask-card__head">
        <Badge tone="blue">추가 확인 필요</Badge>
      </div>
      <div className="tds-ask-card__title">{question.title}</div>
      <p className="tds-ask-card__desc">{question.description}</p>

      <div className="tds-ask-card__fields">
        {question.fields.map((field) => (
          <div key={field.id} className="tds-ask-field">
            <label className="tds-ask-field__label">{field.label}</label>

            {field.type === 'select' && field.options ? (
              <div className="tds-ask-options">
                {field.options.map((opt) => {
                  const selected = values[field.id] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabled}
                      className={[
                        'tds-ask-option',
                        selected ? 'tds-ask-option--selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() =>
                        setValues((prev) => ({
                          ...prev,
                          [field.id]: opt.value,
                        }))
                      }
                    >
                      <span className="tds-ask-option__label">{opt.label}</span>
                      {opt.description ? (
                        <span className="tds-ask-option__desc">{opt.description}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <input
                  type={field.type === 'number' ? 'number' : 'text'}
                  min={field.type === 'number' ? 0 : undefined}
                  className="tds-ask-input"
                  placeholder={field.placeholder}
                  value={values[field.id] ?? ''}
                  disabled={disabled}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [field.id]: e.target.value,
                    }))
                  }
                />
                {field.quickValues && field.quickValues.length > 0 ? (
                  <div className="tds-ask-quick-row">
                    {field.quickValues.map((qv) => (
                      <button
                        key={qv}
                        type="button"
                        disabled={disabled}
                        className={[
                          'tds-ask-quick-btn',
                          values[field.id] === qv ? 'tds-ask-quick-btn--active' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={() =>
                          setValues((prev) => ({
                            ...prev,
                            [field.id]: qv,
                          }))
                        }
                      >
                        {qv}
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </div>
        ))}
      </div>

      <div className="tds-ask-card__actions">
        <Button size="sm" variant="ghost" disabled={disabled} onClick={onCancel}>
          취소
        </Button>
        <Button
          size="sm"
          disabled={disabled || !canSubmit}
          onClick={() => {
            const { args, summary } = buildToolArgs(question, values);
            onConfirm(args, summary);
          }}
        >
          {question.confirmLabel}
        </Button>
      </div>
    </div>
  );
}
