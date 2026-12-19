import { Module } from '@nestjs/common';
import { A2uiModule } from './modules/a2ui/a2ui.module';
import { ConversationModule } from './modules/conversation/conversation.module';
import { LlmModule } from './modules/llm/llm.module';
import { McpModule } from './modules/mcp/mcp.module';
import { OrchestrationModule } from './modules/orchestration/orchestration.module';
import { HealthController } from './shared/presentation/health.controller';
import { SharedModule } from './shared/shared.module';

@Module({
  imports: [
    SharedModule,
    McpModule,
    LlmModule,
    ConversationModule,
    A2uiModule,
    OrchestrationModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
