import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { JwtClaims } from '@repo/shared-types';
import type { Request } from 'express';

export interface AgentAuthContext {
  claims: JwtClaims;
  rawToken: string;
}

export interface AgentAuthenticatedRequest extends Request {
  agentAuth?: AgentAuthContext;
}

export const CurrentAgentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AgentAuthContext => {
    const req = ctx.switchToHttp().getRequest<AgentAuthenticatedRequest>();
    if (!req.agentAuth) {
      throw new Error('AgentAuthContext missing; ensure AgentJwtGuard is applied.');
    }
    return req.agentAuth;
  },
);
