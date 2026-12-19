import {
  A2uiMessageSchema,
  type A2uiComponentNode,
  type A2uiMessage,
  type A2uiSurfaceState,
} from '@repo/shared-types';

export function validateA2uiMessages(messages: readonly unknown[]): A2uiMessage[] {
  const valid: A2uiMessage[] = [];
  for (const raw of messages) {
    const parsed = A2uiMessageSchema.safeParse(raw);
    if (parsed.success) {
      valid.push(parsed.data);
    }
  }
  return valid;
}

function setByPath(
  target: Record<string, unknown>,
  path: string,
  value: unknown,
  mode: 'merge' | 'replace',
): Record<string, unknown> {
  const segments = path.split('.').filter(Boolean);
  if (segments.length === 0) {
    if (mode === 'merge' && typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return { ...target, ...(value as Record<string, unknown>) };
    }
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? { ...(value as Record<string, unknown>) }
      : target;
  }

  const next: Record<string, unknown> = { ...target };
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

export function foldA2uiMessagesToSurfaces(messages: readonly A2uiMessage[]): A2uiSurfaceState[] {
  const map = new Map<string, A2uiSurfaceState>();

  for (const msg of messages) {
    if (msg.type === 'createSurface') {
      const components: Record<string, A2uiComponentNode> = {};
      for (const node of msg.components ?? []) {
        components[node.id] = node;
      }
      map.set(msg.surfaceId, {
        surfaceId: msg.surfaceId,
        catalogId: msg.catalogId,
        rootId: msg.rootId,
        title: msg.title,
        motion: msg.motion,
        components,
        dataModel: msg.dataModel ? { ...msg.dataModel } : {},
        status: 'active',
        revision: 1,
      });
      continue;
    }

    if (msg.type === 'deleteSurface') {
      map.delete(msg.surfaceId);
      continue;
    }

    const existing = map.get(msg.surfaceId);
    if (!existing) continue;

    if (msg.type === 'updateComponents') {
      const nextComponents = { ...existing.components };
      for (const node of msg.components) {
        nextComponents[node.id] = node;
      }
      map.set(msg.surfaceId, {
        ...existing,
        components: nextComponents,
        revision: existing.revision + 1,
      });
      continue;
    }

    if (msg.type === 'updateDataModel') {
      const nextData = msg.path
        ? setByPath(existing.dataModel, msg.path, msg.value, msg.mode)
        : setByPath(existing.dataModel, '', msg.value, msg.mode);
      map.set(msg.surfaceId, {
        ...existing,
        dataModel: nextData,
        revision: existing.revision + 1,
      });
    }
  }

  return Array.from(map.values());
}
