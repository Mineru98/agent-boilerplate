import type { ChatMessageDto, ItemDto, OrderStatus } from '@repo/shared-types';
import type { TenantCatalogSnapshot } from '../../domain/llm-provider.port';

export function parseKeyValueArgs(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  const regex = /(\w+)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const key = match[1];
    const value = match[2] ?? match[3] ?? match[4];
    if (key && value) {
      result[key] = value;
    }
  }
  return result;
}

export function findItemInText(text: string, catalog: TenantCatalogSnapshot): ItemDto | null {
  const idMatch = text.match(/\bITEM-[A-Z0-9-]+\b/i);
  if (idMatch) {
    const targetId = idMatch[0].toUpperCase();
    return catalog.items.find((i) => i.id.toUpperCase() === targetId) ?? null;
  }

  const normalized = text.toLowerCase();
  let best: { item: ItemDto; score: number } | null = null;
  for (const item of catalog.items) {
    const tokens = item.name
      .toLowerCase()
      .split(/[\s()·\-_/]+/)
      .filter((t) => t.length >= 2);
    let score = normalized.includes(item.name.toLowerCase()) ? 100 : 0;
    for (const token of tokens) {
      if (normalized.includes(token)) {
        score += token.length;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { item, score };
    }
  }
  return best?.item ?? null;
}

function findRecentItemFromHistory(
  history: readonly ChatMessageDto[],
  catalog: TenantCatalogSnapshot,
): ItemDto | null {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const msg = history[i];
    if (!msg) continue;
    const idMatches = msg.content.match(/\bITEM-[A-Z0-9-]+\b/gi);
    if (idMatches && idMatches.length > 0) {
      const lastId = idMatches[idMatches.length - 1]!.toUpperCase();
      const found = catalog.items.find((item) => item.id.toUpperCase() === lastId);
      if (found) return found;
    }
    const byName = findItemInText(msg.content, catalog);
    if (byName) return byName;
  }
  return null;
}

function hasBackReference(text: string): boolean {
  return /(그거|그것|그걸|방금|아까|해당\s*품목|위\s*품목|부족한\s*거|제일\s*적은|가장\s*적은)/.test(text);
}

export function resolveExplicitOrContextualItemId(
  text: string,
  kv: Record<string, string>,
  history: readonly ChatMessageDto[],
  catalog: TenantCatalogSnapshot,
): string | null {
  if (kv.item_id) return kv.item_id.toUpperCase();

  const explicitId = text.match(/\bITEM-[A-Z0-9-]+\b/i);
  if (explicitId) return explicitId[0].toUpperCase();

  const matchedByName = findItemInText(text, catalog);
  if (matchedByName) return matchedByName.id;

  if (/부족|제일\s*적은|가장\s*적은|최소/.test(text) && catalog.items.length > 0) {
    const sorted = [...catalog.items].sort((a, b) => a.stock - b.stock);
    if (sorted[0]) return sorted[0].id;
  }

  if (hasBackReference(text)) {
    const fromHistory = findRecentItemFromHistory(history, catalog);
    if (fromHistory) return fromHistory.id;
  }

  return null;
}

export function resolveExplicitOrContextualOrderId(
  text: string,
  kv: Record<string, string>,
  history: readonly ChatMessageDto[],
): string | null {
  if (kv.order_id) return kv.order_id.toUpperCase();

  const explicit = text.match(/\bORD-[A-Z0-9-]+\b/i);
  if (explicit) return explicit[0].toUpperCase();

  if (hasBackReference(text) || /방금\s*주문|아까\s*주문|최근\s*주문/.test(text)) {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      const msg = history[i];
      if (!msg) continue;
      const matches = msg.content.match(/\bORD-[A-Z0-9-]+\b/gi);
      if (matches && matches.length > 0) {
        return matches[matches.length - 1]!.toUpperCase();
      }
    }
  }

  return null;
}

export function extractExplicitQuantity(text: string, kv: Record<string, string>): number | null {
  if (kv.qty !== undefined && !Number.isNaN(Number(kv.qty))) {
    return Math.max(1, Number(kv.qty));
  }
  const m =
    text.match(/(?:qty|수량)\s*[=:]?\s*(\d+)/i) ??
    text.match(/(\d+)\s*(?:개|건|박스|ea)/i);
  return m && m[1] ? Math.max(1, Number(m[1])) : null;
}

export function extractExplicitStockUpdate(
  text: string,
  kv: Record<string, string>,
): { stock?: number; delta?: number } | null {
  if (kv.delta !== undefined && !Number.isNaN(Number(kv.delta))) {
    return { delta: Number(kv.delta) };
  }
  if (kv.stock !== undefined && !Number.isNaN(Number(kv.stock))) {
    return { stock: Math.max(0, Number(kv.stock)) };
  }

  const explicitSigned = text.match(/([+-]\d+)\s*(?:개)?/);
  if (explicitSigned && explicitSigned[1]) {
    return { delta: Number(explicitSigned[1]) };
  }

  const numMatch =
    text.match(/(?:stock|재고|수량)\s*[=:]?\s*(\d+)/i) ??
    text.match(/(\d+)\s*(?:개|박스)/i) ??
    text.match(/(\d+)(?:으로|로)\s*(?:맞춰|변경|수정|설정)/);
  if (!numMatch || !numMatch[1]) {
    return null;
  }

  const amount = Number(numMatch[1]);
  if (
    /추가|입고|늘려|증가|더해|보충|채워/.test(text) &&
    !/(?:으로|로)\s*(?:맞춰|변경|수정|설정)/.test(text)
  ) {
    return { delta: amount };
  }
  if (
    /출고|차감|줄여|감소|빼/.test(text) &&
    !/(?:으로|로)\s*(?:맞춰|변경|수정|설정)/.test(text)
  ) {
    return { delta: -amount };
  }
  return { stock: Math.max(0, amount) };
}

export function parseExplicitCreateItem(
  text: string,
  kv: Record<string, string>,
): { name?: string; stock?: number; price?: number } {
  const priceMatch =
    text.match(/(?:단가|가격|price)\s*[=:]?\s*(\d[\d,]*)/i) ?? text.match(/(\d[\d,]*)\s*원/);
  const stockMatch =
    text.match(/(?:재고|수량|stock)\s*[=:]?\s*(\d+)/i) ?? text.match(/(\d+)\s*개/);

  const price = kv.price
    ? Number(kv.price)
    : priceMatch && priceMatch[1]
      ? Number(priceMatch[1].replaceAll(',', ''))
      : undefined;
  const stock = kv.stock
    ? Number(kv.stock)
    : stockMatch && stockMatch[1]
      ? Number(stockMatch[1])
      : undefined;

  let name = kv.name?.trim() || '';
  if (!name) {
    const quoted = text.match(/["'「]([^"'」]+)["'」]/);
    if (quoted && quoted[1]) {
      name = quoted[1].trim();
    } else {
      name = text
        .replace(/^\/create_item\s*/i, '')
        .replace(/(?:재고|수량|stock|단가|가격|price)\s*[=:]?\s*\d[\d,]*\s*(?:개|원)?/gi, '')
        .replace(/\d[\d,]*\s*(?:개|원)/g, '')
        .replace(
          /(?:새\s*품목|신규\s*품목|품목|상품|제품|등록|추가|생성|해줘|해주세요|만들어줘|넣어줘|하나)/g,
          '',
        )
        .replace(/\s+/g, ' ')
        .trim();
    }
  }

  return {
    ...(name ? { name } : {}),
    ...(stock !== undefined ? { stock: Math.max(0, stock) } : {}),
    ...(price !== undefined ? { price: Math.max(0, price) } : {}),
  };
}

export function extractOrderStatus(text: string, kv: Record<string, string>): OrderStatus | undefined {
  const raw = (kv.status || text).toLowerCase();
  if (/cancel|취소/.test(raw)) return 'cancelled';
  if (/pending|대기|보류/.test(raw)) return 'pending';
  if (/confirm|확정|승인/.test(raw)) return 'confirmed';
  return undefined;
}
