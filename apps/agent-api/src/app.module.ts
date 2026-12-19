import { Module } from '@nestjs/common';
import { ConversationModule } from './modules/conversation/conversation.module';
import { LlmModule } from './modules/llm/llm.module';
import { McpModule } from './modules/mcp/mcp.module';
import { OrchestrationModule } from './modules/orchestration/orchestration.module';
import { HealthController } from './shared/presentation/health.controller';
import { SharedModule } from './shared/shared.module';

@Module({
  imports: [SharedModule, McpModule, LlmModule, ConversationModule, OrchestrationModule],
  controllers: [HealthController],
})
export class AppModule {}
