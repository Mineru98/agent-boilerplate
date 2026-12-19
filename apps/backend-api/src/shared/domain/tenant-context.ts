import type { ActorType, Role, TenantId } from '@repo/shared-types';

export interface TenantContext {
  sub: string;
  tenantId: TenantId;
  role: Role;
  actorType: ActorType;
}
