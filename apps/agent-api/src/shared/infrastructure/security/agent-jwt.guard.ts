import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { parseJwtClaims } from '@repo/shared-types';
import * as jwt from 'jsonwebtoken';
import type { AgentAuthenticatedRequest } from './agent-auth.decorator';

const DEFAULT_JWT_SECRET = 'dev-only-local-jwt-secret-change-in-production-32bytes';

@Injectable()
export class AgentJwtGuard implements CanActivate {
  private readonly secret: string;

  constructor() {
    this.secret = process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AgentAuthenticatedRequest>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: '인증 토큰이 필요합니다. 먼저 로그인해주세요.',
      });
    }

    const rawToken = authHeader.slice('Bearer '.length).trim();
    let decoded: unknown;
    try {
      decoded = jwt.verify(rawToken, this.secret, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: '유효하지 않거나 만료된 토큰입니다.',
      });
    }

    try {
      const parsed = parseJwtClaims(decoded);
      req.agentAuth = {
        claims: {
          ...parsed,
          actor_type: 'agent',
        },
        rawToken,
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_CLAIMS',
        message: '토큰 클레임이 올바르지 않습니다.',
      });
    }
  }
}
