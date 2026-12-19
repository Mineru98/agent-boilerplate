import { Controller, Get, Inject, Module } from '@nestjs/common';
import { AgentJwtGuard } from './auth/jwt-auth.guard';
import { AgentController } from './graph/agent.controller';
import { AgentGraphService } from './graph/agent.graph';
import { createLlmProvider } from './llm/llm-provider.factory';
import { LLM_PROVIDER, type LlmProvider } from './llm/llm-provider.interface';
import { DynamicMcpService } from './mcp/dynamic-mcp.service';
import { ERP_PORT, HttpErpAdapter } from './mcp/erp-client.adapter';
import { McpController } from './mcp/mcp.controller';
import { PolicyEngine } from './mcp/policy-engine';
import { ToolRegistry } from './mcp/tool-registry';
import { PUBSUB_ADAPTER, type PubSubAdapter, RedisPubSubAdapter } from './state/pubsub.adapter';
import { SqliteCheckpointRepo } from './state/sqlite-checkpoint.repo';

@Controller('health')
class HealthController {
  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    @Inject(PUBSUB_ADAPTER) private readonly pubsub: PubSubAdapter,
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

@Module({
  controllers: [HealthController, McpController, AgentController],
  providers: [
    AgentJwtGuard,
    PolicyEngine,
    {
      provide: ERP_PORT,
      useClass: HttpErpAdapter,
    },
    ToolRegistry,
    DynamicMcpService,
    SqliteCheckpointRepo,
    {
      provide: PUBSUB_ADAPTER,
      useClass: RedisPubSubAdapter,
    },
    {
      provide: LLM_PROVIDER,
      useFactory: () => createLlmProvider(process.env),
    },
    AgentGraphService,
  ],
})
export class AppModule {}
