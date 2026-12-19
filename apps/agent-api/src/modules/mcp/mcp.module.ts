import { Module } from '@nestjs/common';
import { DynamicMcpService } from './application/dynamic-mcp.service';
import { ToolRegistry } from './application/tool-registry.service';
import { ERP_PORT } from './domain/erp.port';
import { PolicyEngine } from './domain/policy-engine.service';
import { HttpErpAdapter } from './infrastructure/http-erp.adapter';
import { McpController } from './presentation/mcp.controller';

@Module({
  controllers: [McpController],
  providers: [
    PolicyEngine,
    {
      provide: ERP_PORT,
      useClass: HttpErpAdapter,
    },
    ToolRegistry,
    DynamicMcpService,
  ],
  exports: [ERP_PORT, DynamicMcpService, PolicyEngine],
})
export class McpModule {}
