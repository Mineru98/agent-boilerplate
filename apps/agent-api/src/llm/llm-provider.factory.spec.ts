import { describe, expect, it } from 'vitest';
import { createLlmProvider, resolveConfiguredModel } from './llm-provider.factory';

describe('LlmProviderFactory', () => {
  it('uses deepseek/deepseek-v4.1-flash-eco by default and switches to autoroute when enabled', () => {
    expect(resolveConfiguredModel({})).toBe('deepseek/deepseek-v4.1-flash-eco');
    expect(resolveConfiguredModel({ LLM_USE_AUTOROUTE: 'true' })).toBe(
      'deepseek/deepseek-v4.1-flash-autoroute',
    );
  });

  it('returns MockLlmProvider when MOCK_LLM=true without requiring an API key', () => {
    const provider = createLlmProvider({ MOCK_LLM: 'true' });
    expect(provider.name).toBe('mock-llm');
  });

  it('selects OpenGateway protocol strategy by LLM_PROTOCOL', () => {
    const baseEnv = {
      MOCK_LLM: 'false',
      OPENGATEWAY_API_KEY: 'test-key',
      OPENGATEWAY_BASE_URL: 'https://apis.opengateway.ai/v1',
    };

    expect(createLlmProvider({ ...baseEnv, LLM_PROTOCOL: 'chat_completions' }).name).toBe(
      'opengateway:chat_completions:deepseek/deepseek-v4.1-flash-eco',
    );
    expect(createLlmProvider({ ...baseEnv, LLM_PROTOCOL: 'responses' }).name).toBe(
      'opengateway:responses:deepseek/deepseek-v4.1-flash-eco',
    );
    expect(createLlmProvider({ ...baseEnv, LLM_PROTOCOL: 'messages' }).name).toBe(
      'opengateway:messages:deepseek/deepseek-v4.1-flash-eco',
    );
  });

  it('throws when MOCK_LLM=false and OPENGATEWAY_API_KEY is missing', () => {
    expect(() => createLlmProvider({ MOCK_LLM: 'false' })).toThrow(/OPENGATEWAY_API_KEY/);
  });
});
