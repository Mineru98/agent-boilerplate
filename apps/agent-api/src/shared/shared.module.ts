import { Global, Module } from '@nestjs/common';
import { AgentSqliteService } from './infrastructure/database/agent-sqlite.service';
import { AgentJwtGuard } from './infrastructure/security/agent-jwt.guard';

@Global()
@Module({
  providers: [AgentSqliteService, AgentJwtGuard],
  exports: [AgentSqliteService, AgentJwtGuard],
})
export class SharedModule {}
