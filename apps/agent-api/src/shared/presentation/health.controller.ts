import { Controller, Get, Inject } from '@nestjs/common';
import { PUBSUB_PORT, type PubSubPort } from '../../modules/conversation/domain/pubsub.port';
import { LLM_PROVIDER, type LlmProvider } from '../../modules/llm/domain/llm-provider.port';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    @Inject(PUBSUB_PORT) private readonly pubsub: PubSubPort,
  ) {}

  @Get()
  check() {
    return {
      status: 'ok',
      service: 'agent-api',
      llmProvider: this.llm.name,
      pubsubMode: this.pubsub.mode,
    };
  }
}
