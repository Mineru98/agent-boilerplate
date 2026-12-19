import type { LlmProvider } from './llm-provider.interface';
import { MockLlmProvider } from './mock-llm.provider';
import {
  OpenGatewayChatCompletionsProvider,
  OpenGatewayMessagesProvider,
  OpenGatewayResponsesProvider,
} from './opengateway.provider';

export type LlmProtocol = 'chat_completions' | 'responses' | 'messages';

export function resolveConfiguredModel(env: NodeJS.ProcessEnv = process.env): string {
  const useAutoroute = env.LLM_USE_AUTOROUTE === 'true';
  if (useAutoroute) {
    return (
      env.LLM_AUTOROUTE_MODEL ||
      env.LLM_FALLBACK_MODEL ||
      'deepseek/deepseek-v4.1-flash-autoroute'
    );
  }
  return env.LLM_MODEL || 'deepseek/deepseek-v4.1-flash-eco';
}

export function createLlmProvider(env: NodeJS.ProcessEnv = process.env): LlmProvider {
  if (env.MOCK_LLM === 'true') {
    return new MockLlmProvider();
  }

  const apiKey = env.OPENGATEWAY_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error(
      'OPENGATEWAY_API_KEY is required when MOCK_LLM is not true. Set MOCK_LLM=true for keyless local demo mode.',
    );
  }

  const baseUrl = env.OPENGATEWAY_BASE_URL || 'https://apis.opengateway.ai/v1';
  const model = resolveConfiguredModel(env);
  const protocol = (env.LLM_PROTOCOL || 'chat_completions') as LlmProtocol;

  switch (protocol) {
    case 'chat_completions':
      return new OpenGatewayChatCompletionsProvider({ baseUrl, apiKey, model });
    case 'responses':
      return new OpenGatewayResponsesProvider({ baseUrl, apiKey, model });
    case 'messages':
      return new OpenGatewayMessagesProvider({ baseUrl, apiKey, model });
    default: {
      const _exhaustive: never = protocol;
      throw new Error(`Unsupported LLM_PROTOCOL: ${String(_exhaustive)}`);
    }
  }
}
