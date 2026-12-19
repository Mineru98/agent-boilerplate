import type { McpToolDescriptor } from '@repo/shared-types';

export interface RegisteredMcpTool {
  descriptor: McpToolDescriptor;
  execute: (rawToken: string, rawArgs: Record<string, unknown>) => Promise<unknown>;
}
