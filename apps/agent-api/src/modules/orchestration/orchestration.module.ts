import { Module } from '@nestjs/common';
import { A2uiModule } from '../a2ui/a2ui.module';
import { ConversationModule } from '../conversation/conversation.module';
import { LlmModule } from '../llm/llm.module';
import { McpModule } from '../mcp/mcp.module';
import { AgentGraphService } from './application/agent-graph.service';
import { AgentStreamController } from './presentation/agent-stream.controller';

@Module({
  imports: [McpModule, LlmModule, ConversationModule, A2uiModule],
  controllers: [AgentStreamController],
  providers: [AgentGraphService],
})
export class OrchestrationModule {}
