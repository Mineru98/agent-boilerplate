import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

loadEnv({ path: resolve(process.cwd(), '../../.env') });
loadEnv();

if (process.env.MOCK_LLM === undefined && !process.env.OPENGATEWAY_API_KEY) {
  process.env.MOCK_LLM = 'true';
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });
  app.enableCors({
    origin: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });

  const port = Number(process.env.AGENT_API_PORT || 3002);
  await app.listen(port);
  console.log(
    `[agent-api] listening on http://localhost:${port} (MOCK_LLM=${process.env.MOCK_LLM ?? 'false'})`,
  );
}

void bootstrap();
