import type {
  ApiResponse,
  AuthLoginResponse,
  DemoPreset,
  ItemDto,
  OrderDto,
} from '@repo/shared-types';

const AUTH_API = (import.meta.env.VITE_AUTH_API_URL || 'http://localhost:8080').replace(/\/+$/, '');
const BACKEND_API = (import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:3001').replace(
  /\/+$/,
  '',
);

async function parseJson<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = payload.error as { message?: string } | undefined;
    const message =
      errObj?.message ||
      (typeof payload.message === 'string' ? payload.message : undefined) ||
      (typeof payload.detail === 'string' ? payload.detail : undefined) ||
      `요청 실패 (${res.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export const erpClient = {
  async listPresets(): Promise<DemoPreset[]> {
    const res = await fetch(`${AUTH_API}/auth/presets`);
    const data = await parseJson<{ presets: DemoPreset[] }>(res);
    return data.presets;
  },

  async loginPreset(presetId: string): Promise<AuthLoginResponse> {
    const res = await fetch(`${AUTH_API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset_id: presetId }),
    });
    return parseJson<AuthLoginResponse>(res);
  },

  async loginCredentials(email: string, password: string): Promise<AuthLoginResponse> {
    const res = await fetch(`${AUTH_API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return parseJson<AuthLoginResponse>(res);
  },

  async listItems(token: string): Promise<ItemDto[]> {
    const res = await fetch(`${BACKEND_API}/items`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await parseJson<ApiResponse<ItemDto[]>>(res);
    return body.ok ? body.data : [];
  },

  async createItem(
    token: string,
    input: { name: string; stock: number; price: number },
  ): Promise<ItemDto> {
    const res = await fetch(`${BACKEND_API}/items`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });
    const body = await parseJson<ApiResponse<ItemDto>>(res);
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async updateItemStock(
    token: string,
    id: string,
    payload: { stock?: number; delta?: number },
  ): Promise<ItemDto> {
    const res = await fetch(`${BACKEND_API}/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const body = await parseJson<ApiResponse<ItemDto>>(res);
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async deleteItem(token: string, id: string): Promise<void> {
    const res = await fetch(`${BACKEND_API}/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await parseJson(res);
  },

  async listOrders(token: string): Promise<OrderDto[]> {
    const res = await fetch(`${BACKEND_API}/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await parseJson<ApiResponse<OrderDto[]>>(res);
    return body.ok ? body.data : [];
  },

  async createOrder(token: string, input: { item_id: string; qty: number }): Promise<OrderDto> {
    const res = await fetch(`${BACKEND_API}/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });
    const body = await parseJson<ApiResponse<OrderDto>>(res);
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async updateOrderStatus(
    token: string,
    id: string,
    status: OrderDto['status'],
  ): Promise<OrderDto> {
    const res = await fetch(`${BACKEND_API}/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status }),
    });
    const body = await parseJson<ApiResponse<OrderDto>>(res);
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async deleteOrder(token: string, id: string): Promise<void> {
    const res = await fetch(`${BACKEND_API}/orders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    await parseJson(res);
  },
};
