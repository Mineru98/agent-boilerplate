import {
  A2UI_STANDARD_CATALOG_ID,
  type A2uiComponentNode,
  type A2uiMessage,
  type AskUserQuestionPayload,
  type InventorySummaryDto,
  type ItemDto,
  type OrderDto,
} from '@repo/shared-types';
import { randomUUID } from 'node:crypto';
import type { ToolExecutionRecord } from '../../orchestration/domain/agent-state';

function makeSurfaceId(prefix: string): string {
  return `a2ui-${prefix}-${randomUUID().slice(0, 8)}`;
}

/**
 * Converts an AskUserQuestionPayload into a progressive A2UI v1.0 message sequence:
 * 1) createSurface (shell + motion preset)
 * 2) updateComponents (header, form fields bound via @path, action row)
 * 3) updateDataModel (initial form values)
 */
export function buildElicitationSurfaceMessages(
  question: AskUserQuestionPayload,
): A2uiMessage[] {
  const surfaceId = `a2ui-ask-${question.questionId}`;
  const formDefaults: Record<string, string> = {};
  const fieldIds: string[] = [];
  const fieldNodes: A2uiComponentNode[] = [];

  for (const [idx, field] of question.fields.entries()) {
    const defaultVal = field.defaultValue ?? field.options?.[0]?.value ?? '';
    formDefaults[field.id] = defaultVal;

    const nodeId = `field-${field.id}`;
    fieldIds.push(nodeId);

    if (field.type === 'select' && field.options) {
      fieldNodes.push({
        id: nodeId,
        component: 'Select',
        props: {
          label: field.label,
          bindPath: `form.${field.id}`,
          value: { '@path': `form.${field.id}` },
          required: Boolean(field.required),
          options: field.options,
        },
        motion: { enter: 'fade-up', delayMs: 60 + idx * 45 },
      });
    } else {
      fieldNodes.push({
        id: nodeId,
        component: 'Input',
        props: {
          label: field.label,
          bindPath: `form.${field.id}`,
          value: { '@path': `form.${field.id}` },
          inputType: field.type === 'number' ? 'number' : 'text',
          required: Boolean(field.required),
          placeholder: field.placeholder ?? '',
          quickValues: field.quickValues ?? [],
        },
        motion: { enter: 'fade-up', delayMs: 60 + idx * 45 },
      });
    }
  }

  const components: A2uiComponentNode[] = [
    {
      id: 'root',
      component: 'Card',
      children: ['header-row', 'title-text', 'desc-text', 'fields-col', 'actions-row'],
      props: { variant: 'elicitation', targetTool: question.targetTool },
      motion: { enter: 'scale-in', delayMs: 0 },
    },
    {
      id: 'header-row',
      component: 'Row',
      children: ['badge-kind'],
      props: { align: 'center', justify: 'between' },
      motion: { enter: 'fade-up', delayMs: 20 },
    },
    {
      id: 'badge-kind',
      component: 'Badge',
      props: { label: '추가 확인 필요', tone: 'blue' },
    },
    {
      id: 'title-text',
      component: 'Text',
      props: { text: question.title, variant: 'title' },
      motion: { enter: 'fade-up', delayMs: 35 },
    },
    {
      id: 'desc-text',
      component: 'Text',
      props: { text: question.description, variant: 'caption' },
      motion: { enter: 'fade-up', delayMs: 50 },
    },
    {
      id: 'fields-col',
      component: 'Column',
      children: fieldIds,
      props: { gap: 'md' },
    },
    ...fieldNodes,
    {
      id: 'actions-row',
      component: 'Row',
      children: ['btn-cancel', 'btn-confirm'],
      props: { justify: 'end', gap: 'sm' },
      motion: { enter: 'fade-up', delayMs: 90 + fieldIds.length * 45 },
    },
    {
      id: 'btn-cancel',
      component: 'Button',
      props: {
        label: '취소',
        variant: 'ghost',
        size: 'sm',
        action: {
          actionName: 'cancel_surface',
          targetTool: question.targetTool,
        },
      },
    },
    {
      id: 'btn-confirm',
      component: 'Button',
      props: {
        label: question.confirmLabel,
        variant: 'primary',
        size: 'sm',
        requiresValidForm: true,
        requiredPaths: question.fields
          .filter((f) => f.required)
          .map((f) => `form.${f.id}`),
        action: {
          actionName: 'submit_tool',
          targetTool: question.targetTool,
        },
      },
    },
  ];

  return [
    {
      type: 'createSurface',
      surfaceId,
      catalogId: A2UI_STANDARD_CATALOG_ID,
      rootId: 'root',
      title: question.title,
      motion: { preset: 'spring-up', staggerMs: 45 },
    },
    {
      type: 'updateComponents',
      surfaceId,
      components,
    },
    {
      type: 'updateDataModel',
      surfaceId,
      path: 'form',
      value: formDefaults,
      mode: 'replace',
    },
  ];
}

function isInventorySummary(data: unknown): data is InventorySummaryDto {
  return (
    typeof data === 'object' &&
    data !== null &&
    'item_count' in data &&
    'total_stock' in data &&
    'order_counts' in data
  );
}

function isItemArray(data: unknown): data is ItemDto[] {
  return (
    Array.isArray(data) &&
    (data.length === 0 ||
      (typeof data[0] === 'object' &&
        data[0] !== null &&
        'stock' in data[0] &&
        'price' in data[0]))
  );
}

function isOrderArray(data: unknown): data is OrderDto[] {
  return (
    Array.isArray(data) &&
    (data.length === 0 ||
      (typeof data[0] === 'object' &&
        data[0] !== null &&
        'item_id' in data[0] &&
        'qty' in data[0] &&
        'status' in data[0]))
  );
}

/**
 * Builds rich, interactive A2UI surfaces for tool execution results.
 * Strictly respects RBAC: action buttons are only emitted when the tool is in `allowedTools`.
 */
export function buildToolResultSurfaceMessages(
  execution: ToolExecutionRecord,
  allowedTools: ReadonlySet<string>,
): A2uiMessage[] {
  if (!execution.ok || execution.data === undefined || execution.data === null) {
    return [];
  }

  if (execution.tool === 'get_inventory_summary' && isInventorySummary(execution.data)) {
    return buildInventorySummarySurface(execution.data, allowedTools);
  }

  if (execution.tool === 'list_items' && isItemArray(execution.data)) {
    return buildItemListSurface(execution.data, allowedTools);
  }

  if (execution.tool === 'list_orders' && isOrderArray(execution.data)) {
    return buildOrderListSurface(execution.data, allowedTools);
  }

  return [];
}

function buildInventorySummarySurface(
  summary: InventorySummaryDto,
  allowedTools: ReadonlySet<string>,
): A2uiMessage[] {
  const surfaceId = makeSurfaceId('summary');
  const canUpdateStock = allowedTools.has('update_item_stock');
  const canCreateOrder = allowedTools.has('create_order');

  const lowStockChildren: string[] = [];
  const lowStockNodes: A2uiComponentNode[] = [];

  for (const [idx, item] of summary.low_stock_items.slice(0, 4).entries()) {
    const rowId = `low-item-${idx}`;
    lowStockChildren.push(rowId);
    lowStockNodes.push({
      id: rowId,
      component: 'ListRow',
      props: {
        title: `${item.name} (${item.id})`,
        subtitle: `단가 ${item.price.toLocaleString('ko-KR')}원`,
        badgeLabel: `재고 ${item.stock}개`,
        badgeTone: item.stock <= 5 ? 'danger' : 'warning',
        action: canUpdateStock
          ? {
              label: '+10 입고',
              actionName: 'quick_tool',
              targetTool: 'update_item_stock',
              context: { item_id: item.id, delta: 10 },
              summaryText: `품목 ${item.id} +10개 빠른 입고`,
            }
          : undefined,
      },
      motion: { enter: 'slide-in', delayMs: 120 + idx * 50 },
    });
  }

  const rootChildren = ['head-row', 'metrics-row'];
  if (lowStockChildren.length > 0) {
    rootChildren.push('divider-low', 'low-title', 'low-list');
  }

  const quickActionIds: string[] = [];
  const quickActionNodes: A2uiComponentNode[] = [];
  if (canCreateOrder) {
    quickActionIds.push('quick-order-btn');
    quickActionNodes.push({
      id: 'quick-order-btn',
      component: 'Button',
      props: {
        label: '주문 접수하기',
        variant: 'secondary',
        size: 'sm',
        action: {
          actionName: 'prompt_message',
          context: { message: '새 주문 접수할게' },
          summaryText: '새 주문 접수 시작',
        },
      },
    });
  }
  if (canUpdateStock) {
    quickActionIds.push('quick-stock-btn');
    quickActionNodes.push({
      id: 'quick-stock-btn',
      component: 'Button',
      props: {
        label: '재고 수정하기',
        variant: 'ghost',
        size: 'sm',
        action: {
          actionName: 'prompt_message',
          context: { message: '재고 수정할게' },
          summaryText: '재고 수정 시작',
        },
      },
    });
  }
  if (quickActionIds.length > 0) {
    rootChildren.push('quick-actions');
  }

  const components: A2uiComponentNode[] = [
    {
      id: 'root',
      component: 'Card',
      children: rootChildren,
      props: { variant: 'summary' },
      motion: { enter: 'scale-in', delayMs: 0 },
    },
    {
      id: 'head-row',
      component: 'Row',
      children: ['summary-badge', 'summary-title'],
      props: { align: 'center', gap: 'sm' },
    },
    {
      id: 'summary-badge',
      component: 'Badge',
      props: { label: '실시간 요약', tone: 'blue' },
    },
    {
      id: 'summary-title',
      component: 'Text',
      props: { text: '재고 · 주문 현황 보드', variant: 'title' },
    },
    {
      id: 'metrics-row',
      component: 'Row',
      children: ['metric-items', 'metric-stock', 'metric-orders'],
      props: { layout: 'grid-3', gap: 'sm' },
    },
    {
      id: 'metric-items',
      component: 'Metric',
      props: { label: '등록 품목', value: { '@path': 'summary.itemCount' }, unit: '종' },
      motion: { enter: 'fade-up', delayMs: 40 },
    },
    {
      id: 'metric-stock',
      component: 'Metric',
      props: { label: '총 재고', value: { '@path': 'summary.totalStock' }, unit: '개' },
      motion: { enter: 'fade-up', delayMs: 80 },
    },
    {
      id: 'metric-orders',
      component: 'Metric',
      props: { label: '전체 주문', value: { '@path': 'summary.totalOrders' }, unit: '건' },
      motion: { enter: 'fade-up', delayMs: 120 },
    },
    ...(lowStockChildren.length > 0
      ? [
          { id: 'divider-low', component: 'Divider' as const },
          {
            id: 'low-title',
            component: 'Text' as const,
            props: {
              text: `재고 부족 주의 (${summary.low_stock_items.length}개 품목)`,
              variant: 'label',
            },
          },
          {
            id: 'low-list',
            component: 'Column' as const,
            children: lowStockChildren,
            props: { gap: 'xs' },
          },
          ...lowStockNodes,
        ]
      : []),
    ...(quickActionIds.length > 0
      ? [
          {
            id: 'quick-actions',
            component: 'Row' as const,
            children: quickActionIds,
            props: { justify: 'end', gap: 'sm' },
            motion: { enter: 'fade-up' as const, delayMs: 220 },
          },
          ...quickActionNodes,
        ]
      : []),
  ];

  return [
    {
      type: 'createSurface',
      surfaceId,
      catalogId: A2UI_STANDARD_CATALOG_ID,
      rootId: 'root',
      title: '재고 · 주문 현황 보드',
      motion: { preset: 'spring-up', staggerMs: 45 },
    },
    {
      type: 'updateComponents',
      surfaceId,
      components,
    },
    {
      type: 'updateDataModel',
      surfaceId,
      path: 'summary',
      value: {
        itemCount: summary.item_count,
        totalStock: summary.total_stock,
        totalOrders: summary.order_counts.total,
        totalAssetValue: summary.total_asset_value,
      },
      mode: 'replace',
    },
  ];
}

function buildItemListSurface(
  items: readonly ItemDto[],
  allowedTools: ReadonlySet<string>,
): A2uiMessage[] {
  if (items.length === 0) return [];
  const surfaceId = makeSurfaceId('items');
  const canUpdateStock = allowedTools.has('update_item_stock');
  const canCreateOrder = allowedTools.has('create_order');

  const rowIds: string[] = [];
  const rowNodes: A2uiComponentNode[] = [];

  for (const [idx, item] of items.slice(0, 6).entries()) {
    const rowId = `item-row-${idx}`;
    rowIds.push(rowId);
    rowNodes.push({
      id: rowId,
      component: 'ListRow',
      props: {
        title: `${item.name} (${item.id})`,
        subtitle: `${item.price.toLocaleString('ko-KR')}원`,
        badgeLabel: `재고 ${item.stock}개`,
        badgeTone: item.stock <= 10 ? 'warning' : 'success',
        action: canUpdateStock
          ? {
              label: '+10 입고',
              actionName: 'quick_tool',
              targetTool: 'update_item_stock',
              context: { item_id: item.id, delta: 10 },
              summaryText: `품목 ${item.id} +10개 입고`,
            }
          : canCreateOrder
            ? {
                label: '1개 주문',
                actionName: 'quick_tool',
                targetTool: 'create_order',
                context: { item_id: item.id, qty: 1 },
                summaryText: `품목 ${item.id} × 1개 주문`,
              }
            : undefined,
      },
      motion: { enter: 'slide-in', delayMs: 40 + idx * 45 },
    });
  }

  const components: A2uiComponentNode[] = [
    {
      id: 'root',
      component: 'Card',
      children: ['header', 'items-col'],
      props: { variant: 'list' },
      motion: { enter: 'spring-up' === 'spring-up' ? 'scale-in' : 'fade-up', delayMs: 0 },
    },
    {
      id: 'header',
      component: 'Row',
      children: ['header-badge', 'header-title'],
      props: { align: 'center', gap: 'sm' },
    },
    {
      id: 'header-badge',
      component: 'Badge',
      props: { label: `${items.length}개 품목`, tone: 'blue' },
    },
    {
      id: 'header-title',
      component: 'Text',
      props: { text: '품목 카탈로그', variant: 'title' },
    },
    {
      id: 'items-col',
      component: 'Column',
      children: rowIds,
      props: { gap: 'xs' },
    },
    ...rowNodes,
  ];

  return [
    {
      type: 'createSurface',
      surfaceId,
      catalogId: A2UI_STANDARD_CATALOG_ID,
      rootId: 'root',
      title: '품목 카탈로그',
      motion: { preset: 'spring-up', staggerMs: 45 },
    },
    {
      type: 'updateComponents',
      surfaceId,
      components,
    },
  ];
}

function buildOrderListSurface(
  orders: readonly OrderDto[],
  allowedTools: ReadonlySet<string>,
): A2uiMessage[] {
  if (orders.length === 0) return [];
  const surfaceId = makeSurfaceId('orders');
  const canUpdateStatus = allowedTools.has('update_order_status');

  const rowIds: string[] = [];
  const rowNodes: A2uiComponentNode[] = [];

  for (const [idx, order] of orders.slice(0, 6).entries()) {
    const rowId = `order-row-${idx}`;
    rowIds.push(rowId);
    const tone =
      order.status === 'confirmed'
        ? 'success'
        : order.status === 'pending'
          ? 'warning'
          : 'neutral';

    rowNodes.push({
      id: rowId,
      component: 'ListRow',
      props: {
        title: `${order.id} · ${order.item_name ?? order.item_id}`,
        subtitle: `수량 ${order.qty}개`,
        badgeLabel: order.status,
        badgeTone: tone,
        action:
          canUpdateStatus && order.status !== 'cancelled'
            ? {
                label: '주문 취소',
                actionName: 'quick_tool',
                targetTool: 'update_order_status',
                context: { order_id: order.id, status: 'cancelled' },
                summaryText: `주문 ${order.id} 취소 처리`,
              }
            : undefined,
      },
      motion: { enter: 'slide-in', delayMs: 40 + idx * 45 },
    });
  }

  const components: A2uiComponentNode[] = [
    {
      id: 'root',
      component: 'Card',
      children: ['header', 'orders-col'],
      props: { variant: 'list' },
      motion: { enter: 'scale-in', delayMs: 0 },
    },
    {
      id: 'header',
      component: 'Row',
      children: ['header-badge', 'header-title'],
      props: { align: 'center', gap: 'sm' },
    },
    {
      id: 'header-badge',
      component: 'Badge',
      props: { label: `${orders.length}건`, tone: 'blue' },
    },
    {
      id: 'header-title',
      component: 'Text',
      props: { text: '최근 주문 내역', variant: 'title' },
    },
    {
      id: 'orders-col',
      component: 'Column',
      children: rowIds,
      props: { gap: 'xs' },
    },
    ...rowNodes,
  ];

  return [
    {
      type: 'createSurface',
      surfaceId,
      catalogId: A2UI_STANDARD_CATALOG_ID,
      rootId: 'root',
      title: '최근 주문 내역',
      motion: { preset: 'spring-up', staggerMs: 45 },
    },
    {
      type: 'updateComponents',
      surfaceId,
      components,
    },
  ];
}
