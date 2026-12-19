import type { AuthLoginResponse, DemoPreset } from '@repo/shared-types';
import { API_ENDPOINTS, requestJson } from '@/shared/api';

export const authApi = {
  async listPresets(): Promise<DemoPreset[]> {
    const data = await requestJson<{ presets: DemoPreset[] }>(
      `${API_ENDPOINTS.auth}/auth/presets`,
    );
    return data.presets;
  },

  loginPreset(presetId: string): Promise<AuthLoginResponse> {
    return requestJson<AuthLoginResponse>(`${API_ENDPOINTS.auth}/auth/login`, {
      method: 'POST',
      body: { preset_id: presetId },
    });
  },

  loginCredentials(email: string, password: string): Promise<AuthLoginResponse> {
    return requestJson<AuthLoginResponse>(`${API_ENDPOINTS.auth}/auth/login`, {
      method: 'POST',
      body: { email, password },
    });
  },
};
