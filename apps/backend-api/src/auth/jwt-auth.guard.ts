import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DELETE_DENIED_MESSAGE, parseJwtClaims, type Role } from '@repo/shared-types';
import jwt from 'jsonwebtoken';
import {
  type AuthenticatedRequest,
  HUMAN_ONLY_KEY,
  ROLES_KEY,
} from './tenant-context.decorator';

const DEFAULT_JWT_SECRET = 'dev-only-local-jwt-secret-change-in-production-32bytes';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly secret: string;

  constructor(@Inject(Reflector) private readonly reflector: Reflector) {
    this.secret = process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: '인증 토큰이 필요합니다. 먼저 데모 계정으로 로그인해주세요.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    let decoded: unknown;
    try {
      decoded = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: '유효하지 않거나 만료된 토큰입니다.',
      });
    }

    let claims;
    try {
      claims = parseJwtClaims(decoded);
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_CLAIMS',
        message: '토큰 클레임 형식이 올바르지 않습니다.',
      });
    }

    const headerActor = req.headers['x-actor-type'];
    const effectiveActor =
      claims.actor_type === 'agent' || headerActor === 'agent' ? 'agent' : 'human';

    req.tenantContext = {
      sub: claims.sub,
      tenantId: claims.tenant_id,
      role: claims.role,
      actorType: effectiveActor,
    };

    const humanOnly = this.reflector.getAllAndOverride<boolean>(HUMAN_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (humanOnly && effectiveActor === 'agent') {
      throw new ForbiddenException({
        code: 'DELETE_FORBIDDEN',
        message: DELETE_DENIED_MESSAGE,
      });
    }

    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredRoles && !requiredRoles.includes(claims.role)) {
      throw new ForbiddenException({
        code: 'ROLE_FORBIDDEN',
        message: `현재 역할(${claims.role})로는 이 작업을 수행할 수 없습니다.`,
      });
    }

    return true;
  }
}
