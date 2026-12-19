import type { AskUserQuestionPayload } from '@repo/shared-types';
import { Badge, Button } from '@repo/ui';
import { useState } from 'react';
import { resolveAskUserToolArgs } from '../model/toolArgsStrategy';
import { AskUserInputField } from './AskUserInputField';
import { AskUserResolvedCard } from './AskUserResolvedCard';
import { AskUserSelectField } from './AskUserSelectField';

export interface AskUserCardProps {
  question: AskUserQuestionPayload;
  status: 'pending' | 'confirmed' | 'cancelled';
  confirmedSummary?: string;
  disabled?: boolean;
  onConfirm: (args: Record<string, unknown>, summaryText: string) => void;
  onCancel: () => void;
}

function buildInitialValues(question: AskUserQuestionPayload): Record<string, string> {
  const initial: Record<string, string> = {};
  for (const field of question.fields) {
    initial[field.id] = field.defaultValue ?? field.options?.[0]?.value ?? '';
  }
  return initial;
}

export function AskUserCard({
  question,
  status,
  confirmedSummary,
  disabled,
  onConfirm,
  onCancel,
}: AskUserCardProps) {
  const [values, setValues] = useState<Record<string, string>>(() => buildInitialValues(question));

  if (status === 'confirmed' || status === 'cancelled') {
    return (
      <AskUserResolvedCard
        status={status}
        title={question.title}
        confirmedSummary={confirmedSummary}
      />
    );
  }

  const updateField = (fieldId: string, nextValue: string) => {
    setValues((prev) => ({ ...prev, [fieldId]: nextValue }));
  };

  const canSubmit = question.fields.every(
    (field) => !field.required || (values[field.id] ?? '').trim().length > 0,
  );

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
              <AskUserSelectField
                field={field}
                value={values[field.id] ?? ''}
                disabled={disabled}
                onChange={(val) => updateField(field.id, val)}
              />
            ) : (
              <AskUserInputField
                field={field}
                value={values[field.id] ?? ''}
                disabled={disabled}
                onChange={(val) => updateField(field.id, val)}
              />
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
            const { args, summary } = resolveAskUserToolArgs(question, values);
            onConfirm(args, summary);
          }}
        >
          {question.confirmLabel}
        </Button>
      </div>
    </div>
  );
}
