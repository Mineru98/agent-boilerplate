import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@repo/shared-types';
import type { Request } from 'express';
import type { TenantContext } from '../../domain/tenant-context';

export interface AuthenticatedRequest extends Request {
  tenantContext?: TenantContext;
}

export const ROLES_KEY = 'required_roles';
export const HUMAN_ONLY_KEY = 'human_only';

export const RequireRoles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
export const HumanOnly = () => SetMetadata(HUMAN_ONLY_KEY, true);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.tenantContext) {
      throw new Error('TenantContext missing on request; ensure JwtAuthGuard is applied.');
    }
    return req.tenantContext;
  },
);
