import type { ApiResponse, ItemDto } from '@repo/shared-types';
import { API_ENDPOINTS, requestJson } from '@/shared/api';

export interface CreateItemPayload {
  name: string;
  stock: number;
  price: number;
}

export interface UpdateItemStockPayload {
  stock?: number;
  delta?: number;
}

export const itemApi = {
  async list(token: string): Promise<ItemDto[]> {
    const body = await requestJson<ApiResponse<ItemDto[]>>(`${API_ENDPOINTS.backend}/items`, {
      token,
    });
    return body.ok ? body.data : [];
  },

  async create(token: string, input: CreateItemPayload): Promise<ItemDto> {
    const body = await requestJson<ApiResponse<ItemDto>>(`${API_ENDPOINTS.backend}/items`, {
      method: 'POST',
      token,
      body: input,
    });
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async updateStock(
    token: string,
    id: string,
    payload: UpdateItemStockPayload,
  ): Promise<ItemDto> {
    const body = await requestJson<ApiResponse<ItemDto>>(
      `${API_ENDPOINTS.backend}/items/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        token,
        body: payload,
      },
    );
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async remove(token: string, id: string): Promise<void> {
    await requestJson(`${API_ENDPOINTS.backend}/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
  },
};
