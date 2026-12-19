import { Module } from '@nestjs/common';
import { InventoryModule } from './modules/inventory/inventory.module';
import { OrderModule } from './modules/order/order.module';
import { SharedModule } from './shared/shared.module';

@Module({
  imports: [SharedModule, OrderModule, InventoryModule],
})
export class AppModule {}
