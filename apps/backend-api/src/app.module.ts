import { Controller, Get, Module } from '@nestjs/common';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { SqliteService } from './db/sqlite.service';
import { ERP_REPOSITORY, SqliteErpRepository } from './erp/erp.repository';
import { ErpService } from './erp/erp.service';
import { ItemsController } from './erp/items.controller';
import { OrdersController } from './erp/orders.controller';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'backend-api' };
  }
}

@Module({
  controllers: [HealthController, ItemsController, OrdersController],
  providers: [
    SqliteService,
    JwtAuthGuard,
    ErpService,
    {
      provide: ERP_REPOSITORY,
      useClass: SqliteErpRepository,
    },
  ],
})
export class AppModule {}
