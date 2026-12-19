import type { JwtClaims } from '@repo/shared-types';

export interface AgentAuthContext {
  claims: JwtClaims;
  rawToken: string;
}
