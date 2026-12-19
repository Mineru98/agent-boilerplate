import { ForbiddenException, HttpException, Inject, Injectable } from '@nestjs/common';
import type { JwtClaims, McpToolCallResult, McpToolDescriptor } from '@repo/shared-types';
import type { ErpCallError } from '../domain/erp.port';
import { PolicyEngine } from '../domain/policy-engine.service';
import { ToolRegistry } from './tool-registry.service';

@Injectable()
export class DynamicMcpService {
  constructor(
    @Inject(PolicyEngine) private readonly policy: PolicyEngine,
    @Inject(ToolRegistry) private readonly registry: ToolRegistry,
  ) {}

  listAllowedTools(claims: JwtClaims): McpToolDescriptor[] {
    return this.policy.filterAllowed(claims, this.registry.listDescriptors());
  }

  async callTool(
    claims: JwtClaims,
    rawToken: string,
    toolName: string,
    args: Record<string, unknown> = {},
  ): Promise<McpToolCallResult> {
    const decision = this.policy.evaluate(claims, toolName);
    if (decision.kind === 'deny') {
      throw new ForbiddenException({
        code: decision.code,
        message: decision.message,
      });
    }

    const registered = this.registry.get(decision.tool);
    if (!registered) {
      throw new ForbiddenException({
        code: 'UNKNOWN_TOOL',
        message: `툴이 등록되어 있지 않습니다: ${toolName}`,
      });
    }

    try {
      const data = await registered.execute(rawToken, args);
      return { tool: decision.tool, ok: true, data };
    } catch (err) {
      if (err instanceof HttpException) {
        throw err;
      }
      const erpErr = err as Partial<ErpCallError>;
      if (typeof erpErr.status === 'number') {
        throw new HttpException(
          {
            code: erpErr.code || 'ERP_ERROR',
            message: erpErr.message || 'ERP 처리 중 오류가 발생했습니다.',
          },
          erpErr.status,
        );
      }
      throw err;
    }
  }
}
