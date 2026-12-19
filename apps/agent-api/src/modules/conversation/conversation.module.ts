import { Module } from '@nestjs/common';
import { ConversationService } from './application/conversation.service';
import { CHECKPOINT_REPOSITORY } from './domain/checkpoint.repository.port';
import { PUBSUB_PORT } from './domain/pubsub.port';
import { THREAD_REPOSITORY } from './domain/thread.repository.port';
import { RedisPubSubAdapter } from './infrastructure/redis-pubsub.adapter';
import { SqliteCheckpointRepository } from './infrastructure/sqlite-checkpoint.repository';
import { SqliteThreadRepository } from './infrastructure/sqlite-thread.repository';
import { ThreadsController } from './presentation/threads.controller';

@Module({
  controllers: [ThreadsController],
  providers: [
    ConversationService,
    {
      provide: THREAD_REPOSITORY,
      useClass: SqliteThreadRepository,
    },
    {
      provide: CHECKPOINT_REPOSITORY,
      useClass: SqliteCheckpointRepository,
    },
    {
      provide: PUBSUB_PORT,
      useClass: RedisPubSubAdapter,
    },
  ],
  exports: [THREAD_REPOSITORY, CHECKPOINT_REPOSITORY, PUBSUB_PORT, ConversationService],
})
export class ConversationModule {}
