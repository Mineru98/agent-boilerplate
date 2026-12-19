import { z } from 'zod';

export const ROLES = ['admin', 'staff', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const TENANTS = ['tenant-a', 'tenant-b'] as const;
export type TenantId = (typeof TENANTS)[number];

export const ACTOR_TYPES = ['human', 'agent'] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];

export const RoleSchema = z.enum(ROLES);
export const TenantIdSchema = z.enum(TENANTS);
export const ActorTypeSchema = z.enum(ACTOR_TYPES);

export const JwtClaimsSchema = z.object({
  sub: z.string().min(1),
  tenant_id: TenantIdSchema,
  role: RoleSchema,
  actor_type: ActorTypeSchema,
  exp: z.number().int().positive(),
  iat: z.number().int().positive().optional(),
});

export type JwtClaims = z.infer<typeof JwtClaimsSchema>;

export function parseJwtClaims(input: unknown): JwtClaims {
  return JwtClaimsSchema.parse(input);
}

export interface DemoPreset {
  id: string;
  label: string;
  company: string;
  name: string;
  title: string;
  email: string;
  sub: string;
  tenant_id: TenantId;
  role: Role;
  actor_type: ActorType;
  description: string;
}

export interface AuthLoginResponse {
  token: string;
  claims: JwtClaims;
  expires_in: number;
}
