import {
  isA2uiPathBinding,
  type A2uiComponentNode,
  type A2uiMessage,
  type A2uiSurfaceState,
} from '@repo/shared-types';

export function getDataModelPath(dataModel: Record<string, unknown>, path: string): unknown {
  const segments = path.split('.').filter(Boolean);
  let cursor: unknown = dataModel;
  for (const key of segments) {
    if (typeof cursor !== 'object' || cursor === null || !(key in cursor)) {
      return undefined;
    }
    cursor = (cursor as Record<string, unknown>)[key];
  }
  return cursor;
}

export function setDataModelPath(
  dataModel: Record<string, unknown>,
  path: string,
  value: unknown,
  mode: 'merge' | 'replace' = 'replace',
): Record<string, unknown> {
  const segments = path.split('.').filter(Boolean);
  if (segments.length === 0) {
    if (mode === 'merge' && typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return { ...dataModel, ...(value as Record<string, unknown>) };
    }
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? { ...(value as Record<string, unknown>) }
      : dataModel;
  }

  const next: Record<string, unknown> = { ...dataModel };
  let cursor: Record<string, unknown> = next;

  for (let i = 0; i < segments.length - 1; i++) {
    const key = segments[i]!;
    const existing = cursor[key];
    const cloned =
      typeof existing === 'object' && existing !== null && !Array.isArray(existing)
        ? { ...(existing as Record<string, unknown>) }
        : {};
    cursor[key] = cloned;
    cursor = cloned;
  }

  const lastKey = segments[segments.length - 1]!;
  const prevLeaf = cursor[lastKey];
  if (
    mode === 'merge' &&
    typeof prevLeaf === 'object' &&
    prevLeaf !== null &&
    !Array.isArray(prevLeaf) &&
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  ) {
    cursor[lastKey] = {
      ...(prevLeaf as Record<string, unknown>),
      ...(value as Record<string, unknown>),
    };
  } else {
    cursor[lastKey] = value;
  }

  return next;
}

export function resolveBoundValue(
  raw: unknown,
  dataModel: Record<string, unknown>,
): unknown {
  if (isA2uiPathBinding(raw)) {
    return getDataModelPath(dataModel, raw['@path']);
  }
  return raw;
}

export function applyA2uiMessageToMap(
  current: Record<string, A2uiSurfaceState> | undefined,
  message: A2uiMessage,
): Record<string, A2uiSurfaceState> {
  const next: Record<string, A2uiSurfaceState> = { ...(current ?? {}) };

  if (message.type === 'createSurface') {
    const components: Record<string, A2uiComponentNode> = {};
    for (const node of message.components ?? []) {
      components[node.id] = node;
    }
    next[message.surfaceId] = {
      surfaceId: message.surfaceId,
      catalogId: message.catalogId,
      rootId: message.rootId,
      title: message.title,
      motion: message.motion,
      components,
      dataModel: message.dataModel ? { ...message.dataModel } : {},
      status: 'active',
      revision: 1,
    };
    return next;
  }

  if (message.type === 'deleteSurface') {
    delete next[message.surfaceId];
    return next;
  }

  const existing = next[message.surfaceId];
  if (!existing) {
    return next;
  }

  if (message.type === 'updateComponents') {
    const updatedComponents: Record<string, A2uiComponentNode> = { ...existing.components };
    for (const node of message.components) {
      updatedComponents[node.id] = node;
    }
    next[message.surfaceId] = {
      ...existing,
      components: updatedComponents,
      revision: existing.revision + 1,
    };
    return next;
  }

  if (message.type === 'updateDataModel') {
    const nextData = setDataModelPath(
      existing.dataModel,
      message.path ?? '',
      message.value,
      message.mode,
    );
    next[message.surfaceId] = {
      ...existing,
      dataModel: nextData,
      revision: existing.revision + 1,
    };
    return next;
  }

  return next;
}
