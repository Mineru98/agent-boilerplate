import type { ApiResponse, OrderDto } from '@repo/shared-types';
import { API_ENDPOINTS, requestJson } from '@/shared/api';

export interface CreateOrderPayload {
  item_id: string;
  qty: number;
}

export const orderApi = {
  async list(token: string): Promise<OrderDto[]> {
    const body = await requestJson<ApiResponse<OrderDto[]>>(`${API_ENDPOINTS.backend}/orders`, {
      token,
    });
    return body.ok ? body.data : [];
  },

  async create(token: string, input: CreateOrderPayload): Promise<OrderDto> {
    const body = await requestJson<ApiResponse<OrderDto>>(`${API_ENDPOINTS.backend}/orders`, {
      method: 'POST',
      token,
      body: input,
    });
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async updateStatus(
    token: string,
    id: string,
    status: OrderDto['status'],
  ): Promise<OrderDto> {
    const body = await requestJson<ApiResponse<OrderDto>>(
      `${API_ENDPOINTS.backend}/orders/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        token,
        body: { status },
      },
    );
    if (!body.ok) throw new Error(body.error.message);
    return body.data;
  },

  async remove(token: string, id: string): Promise<void> {
    await requestJson(`${API_ENDPOINTS.backend}/orders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
  },
};
