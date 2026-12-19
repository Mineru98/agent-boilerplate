import { Module } from '@nestjs/common';
import { LLM_PROVIDER } from './domain/llm-provider.port';
import { createLlmProvider } from './infrastructure/llm-provider.factory';

@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      useFactory: () => createLlmProvider(process.env),
    },
  ],
  exports: [LLM_PROVIDER],
})
export class LlmModule {}
