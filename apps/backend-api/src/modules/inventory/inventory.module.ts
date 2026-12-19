import { Module } from '@nestjs/common';
import { OrderModule } from '../order/order.module';
import { InventoryService } from './application/inventory.service';
import { ITEM_REPOSITORY } from './domain/item.repository.port';
import { SqliteItemRepository } from './infrastructure/sqlite-item.repository';
import { ItemsController } from './presentation/items.controller';

@Module({
  imports: [OrderModule],
  controllers: [ItemsController],
  providers: [
    InventoryService,
    {
      provide: ITEM_REPOSITORY,
      useClass: SqliteItemRepository,
    },
  ],
  exports: [ITEM_REPOSITORY, InventoryService],
})
export class InventoryModule {}
