import type { Role } from '@repo/shared-types';
import { Badge } from '@repo/ui';
import { getRoleBadgeTone, ROLE_LABELS } from '../model/roles';

export interface RoleBadgeProps {
  role: Role;
}

export function RoleBadge({ role }: RoleBadgeProps) {
  return <Badge tone={getRoleBadgeTone(role)}>{ROLE_LABELS[role]}</Badge>;
}
