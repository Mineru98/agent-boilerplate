import { Global, Module } from '@nestjs/common';
import { SqliteService } from './infrastructure/database/sqlite.service';
import { JwtAuthGuard } from './infrastructure/security/jwt-auth.guard';
import { HealthController } from './presentation/health.controller';

@Global()
@Module({
  controllers: [HealthController],
  providers: [SqliteService, JwtAuthGuard],
  exports: [SqliteService, JwtAuthGuard],
})
export class SharedModule {}
