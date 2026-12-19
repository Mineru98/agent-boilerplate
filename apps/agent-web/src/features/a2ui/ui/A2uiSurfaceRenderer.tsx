import type {
  A2uiActionPayload,
  A2uiComponentNode,
  A2uiSurfaceState,
} from '@repo/shared-types';
import { Badge, Button, type BadgeTone } from '@repo/ui';
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';
import {
  getDataModelPath,
  resolveBoundValue,
  setDataModelPath,
} from '../model/surfaceReducer';

export interface A2uiSurfaceRendererProps {
  surface: A2uiSurfaceState;
  disabled?: boolean;
  onAction: (action: A2uiActionPayload) => void;
}

interface SelectOptionItem {
  value: string;
  label: string;
  description?: string;
}

interface ActionDescriptor {
  actionName: string;
  targetTool?: string;
  context?: Record<string, unknown>;
  summaryText?: string;
  label?: string;
}

function getMotionProps(node: A2uiComponentNode, fallbackIndex: number, staggerMs: number): {
  className: string;
  style?: CSSProperties;
} {
  const enter = node.motion?.enter;
  if (!enter || enter === 'none') {
    return { className: '' };
  }
  const delayMs = node.motion?.delayMs ?? fallbackIndex * staggerMs;
  return {
    className: `tds-a2ui-node--${enter}`,
    style: { '--a2ui-delay': `${delayMs}ms` } as CSSProperties,
  };
}

function asBadgeTone(raw: unknown): BadgeTone {
  if (raw === 'blue' || raw === 'success' || raw === 'warning' || raw === 'danger') {
    return raw;
  }
  return 'neutral';
}

export function A2uiSurfaceRenderer({
  surface,
  disabled,
  onAction,
}: A2uiSurfaceRendererProps) {
  const [localDataModel, setLocalDataModel] = useState<Record<string, unknown>>(
    () => surface.dataModel,
  );

  useEffect(() => {
    setLocalDataModel(surface.dataModel);
  }, [surface.revision, surface.dataModel]);

  if (surface.status === 'confirmed') {
    return (
      <div
        className="tds-a2ui-surface tds-a2ui-card tds-a2ui-card--resolved"
        data-testid="a2ui-surface-resolved"
      >
        <div className="tds-a2ui-row tds-a2ui-row--align-center">
          <Badge tone="success">입력 확정됨</Badge>
          {surface.title ? <span className="tds-caption">{surface.title}</span> : null}
        </div>
        {surface.resolvedSummary ? (
          <div className="tds-a2ui-text--body">{surface.resolvedSummary}</div>
        ) : null}
      </div>
    );
  }

  if (surface.status === 'cancelled') {
    return (
      <div
        className="tds-a2ui-surface tds-a2ui-card tds-a2ui-card--resolved"
        data-testid="a2ui-surface-cancelled"
      >
        <div className="tds-a2ui-row tds-a2ui-row--align-center">
          <Badge tone="neutral">취소됨</Badge>
          <span className="tds-caption">작업을 실행하지 않고 취소했습니다.</span>
        </div>
      </div>
    );
  }

  const rootNode = surface.components[surface.rootId];
  if (!rootNode) {
    return null;
  }

  const staggerMs = surface.motion?.staggerMs ?? 45;
  const surfacePreset = surface.motion?.preset ?? 'spring-up';

  const updatePath = (path: string, value: unknown) => {
    setLocalDataModel((prev) => setDataModelPath(prev, path, value, 'replace'));
  };

  const triggerAction = (descriptor: ActionDescriptor) => {
    onAction({
      surfaceId: surface.surfaceId,
      actionName: descriptor.actionName,
      targetTool: descriptor.targetTool,
      context: descriptor.context,
      dataModel: localDataModel,
      summaryText: descriptor.summaryText,
    });
  };

  const renderNode = (nodeId: string, index: number, visited: Set<string>): ReactNode => {
    if (visited.has(nodeId)) return null;
    const node = surface.components[nodeId];
    if (!node) return null;

    const nextVisited = new Set(visited);
    nextVisited.add(nodeId);

    const props = node.props ?? {};
    const motion = getMotionProps(node, index, staggerMs);
    const children = (node.children ?? []).map((childId, childIdx) =>
      renderNode(childId, childIdx, nextVisited),
    );

    switch (node.component) {
      case 'Card':
        return (
          <div
            key={node.id}
            className={['tds-a2ui-card', motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            {children}
          </div>
        );

      case 'Column': {
        const gap = props.gap === 'xs' ? 'tds-a2ui-col--gap-xs' : props.gap === 'md' ? 'tds-a2ui-col--gap-md' : '';
        return (
          <div
            key={node.id}
            className={['tds-a2ui-col', gap, motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            {children}
          </div>
        );
      }

      case 'Row': {
        const classes = [
          'tds-a2ui-row',
          props.align === 'center' ? 'tds-a2ui-row--align-center' : '',
          props.justify === 'between' ? 'tds-a2ui-row--justify-between' : '',
          props.justify === 'end' ? 'tds-a2ui-row--justify-end' : '',
          props.layout === 'grid-3' ? 'tds-a2ui-row--grid-3' : '',
          motion.className,
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div key={node.id} className={classes} style={motion.style}>
            {children}
          </div>
        );
      }

      case 'Text': {
        const text = String(resolveBoundValue(props.text, localDataModel) ?? '');
        const variant =
          props.variant === 'title' ||
          props.variant === 'label' ||
          props.variant === 'caption'
            ? props.variant
            : 'body';
        return (
          <div
            key={node.id}
            className={[`tds-a2ui-text--${variant}`, motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            {text}
          </div>
        );
      }

      case 'Badge': {
        const label = String(resolveBoundValue(props.label, localDataModel) ?? '');
        return (
          <span key={node.id} className={motion.className} style={motion.style}>
            <Badge tone={asBadgeTone(props.tone)}>{label}</Badge>
          </span>
        );
      }

      case 'Metric': {
        const label = String(resolveBoundValue(props.label, localDataModel) ?? '');
        const rawVal = resolveBoundValue(props.value, localDataModel);
        const formatted =
          typeof rawVal === 'number' ? rawVal.toLocaleString('ko-KR') : String(rawVal ?? '-');
        const unit = typeof props.unit === 'string' ? props.unit : '';
        return (
          <div
            key={node.id}
            className={['tds-a2ui-metric', motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            <span className="tds-a2ui-metric__label">{label}</span>
            <span
              key={`${node.id}-${formatted}`}
              className="tds-a2ui-metric__value"
            >
              {formatted}
              {unit ? <span className="tds-a2ui-metric__unit">{unit}</span> : null}
            </span>
          </div>
        );
      }

      case 'ListRow': {
        const title = String(resolveBoundValue(props.title, localDataModel) ?? '');
        const subtitle = props.subtitle
          ? String(resolveBoundValue(props.subtitle, localDataModel) ?? '')
          : '';
        const badgeLabel = props.badgeLabel
          ? String(resolveBoundValue(props.badgeLabel, localDataModel) ?? '')
          : '';
        const rowAction = props.action as ActionDescriptor | undefined;

        return (
          <div
            key={node.id}
            className={['tds-a2ui-list-row', motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            <div className="tds-a2ui-list-row__main">
              <span className="tds-a2ui-list-row__title">{title}</span>
              {subtitle ? <span className="tds-a2ui-list-row__subtitle">{subtitle}</span> : null}
            </div>
            <div className="tds-a2ui-list-row__right">
              {badgeLabel ? (
                <Badge tone={asBadgeTone(props.badgeTone)}>{badgeLabel}</Badge>
              ) : null}
              {rowAction?.label ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => triggerAction(rowAction)}
                >
                  {rowAction.label}
                </Button>
              ) : null}
            </div>
          </div>
        );
      }

      case 'Select': {
        const label = String(props.label ?? '');
        const bindPath = typeof props.bindPath === 'string' ? props.bindPath : '';
        const currentValue = String(resolveBoundValue(props.value, localDataModel) ?? '');
        const options = Array.isArray(props.options)
          ? (props.options as SelectOptionItem[])
          : [];

        return (
          <div
            key={node.id}
            className={['tds-a2ui-field', motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            <label className="tds-a2ui-field__label">{label}</label>
            <div className="tds-a2ui-options">
              {options.map((opt) => {
                const selected = currentValue === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled}
                    className={[
                      'tds-a2ui-option',
                      selected ? 'tds-a2ui-option--selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => {
                      if (bindPath) updatePath(bindPath, opt.value);
                    }}
                  >
                    <span className="tds-a2ui-option__label">{opt.label}</span>
                    {opt.description ? (
                      <span className="tds-a2ui-option__desc">{opt.description}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case 'Input': {
        const label = String(props.label ?? '');
        const bindPath = typeof props.bindPath === 'string' ? props.bindPath : '';
        const inputType = props.inputType === 'number' ? 'number' : 'text';
        const placeholder = typeof props.placeholder === 'string' ? props.placeholder : '';
        const currentValue = String(resolveBoundValue(props.value, localDataModel) ?? '');
        const quickValues = Array.isArray(props.quickValues)
          ? (props.quickValues as string[])
          : [];

        return (
          <div
            key={node.id}
            className={['tds-a2ui-field', motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            <label className="tds-a2ui-field__label">{label}</label>
            <input
              type={inputType}
              min={inputType === 'number' ? 0 : undefined}
              className="tds-a2ui-input"
              placeholder={placeholder}
              value={currentValue}
              disabled={disabled}
              onChange={(e) => {
                if (bindPath) updatePath(bindPath, e.target.value);
              }}
            />
            {quickValues.length > 0 ? (
              <div className="tds-a2ui-quick-row">
                {quickValues.map((qv) => (
                  <button
                    key={qv}
                    type="button"
                    disabled={disabled}
                    className={[
                      'tds-a2ui-quick-btn',
                      currentValue === qv ? 'tds-a2ui-quick-btn--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => {
                      if (bindPath) updatePath(bindPath, qv);
                    }}
                  >
                    {qv}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        );
      }

      case 'Button': {
        const label = String(resolveBoundValue(props.label, localDataModel) ?? '');
        const variant =
          props.variant === 'ghost' ||
          props.variant === 'secondary' ||
          props.variant === 'danger'
            ? props.variant
            : 'primary';
        const btnAction = props.action as ActionDescriptor | undefined;
        const requiredPaths = Array.isArray(props.requiredPaths)
          ? (props.requiredPaths as string[])
          : [];
        const formValid =
          !props.requiresValidForm ||
          requiredPaths.every((path) => {
            const v = getDataModelPath(localDataModel, path);
            return v !== undefined && v !== null && String(v).trim().length > 0;
          });

        return (
          <span key={node.id} className={motion.className} style={motion.style}>
            <Button
              size="sm"
              variant={variant}
              disabled={disabled || !formValid}
              onClick={() => {
                if (btnAction) triggerAction(btnAction);
              }}
            >
              {label}
            </Button>
          </span>
        );
      }

      case 'Divider':
        return <div key={node.id} className="tds-a2ui-divider" />;

      case 'Callout': {
        const text = String(resolveBoundValue(props.text, localDataModel) ?? '');
        return (
          <div
            key={node.id}
            className={['tds-a2ui-callout', motion.className].filter(Boolean).join(' ')}
            style={motion.style}
          >
            {text}
          </div>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div
      className={[
        'tds-a2ui-surface',
        surfacePreset !== 'none' ? `tds-a2ui-surface--${surfacePreset}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid="a2ui-surface"
      data-surface-id={surface.surfaceId}
    >
      {renderNode(surface.rootId, 0, new Set())}
    </div>
  );
}
