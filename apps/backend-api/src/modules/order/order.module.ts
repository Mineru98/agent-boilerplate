import { Module } from '@nestjs/common';
import { OrderService } from './application/order.service';
import { ORDER_REPOSITORY } from './domain/order.repository.port';
import { SqliteOrderRepository } from './infrastructure/sqlite-order.repository';
import { OrdersController } from './presentation/orders.controller';

@Module({
  controllers: [OrdersController],
  providers: [
    OrderService,
    {
      provide: ORDER_REPOSITORY,
      useClass: SqliteOrderRepository,
    },
  ],
  exports: [ORDER_REPOSITORY, OrderService],
})
export class OrderModule {}
