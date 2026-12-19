import type { JwtClaims, Role } from '@repo/shared-types';
import type { BadgeTone } from '@repo/ui';

export const ROLE_LABELS: Record<Role, string> = {
  admin: '관리자',
  staff: '담당자',
  viewer: '열람자',
};

export function getRoleBadgeTone(role: Role): BadgeTone {
  if (role === 'admin') return 'success';
  if (role === 'staff') return 'blue';
  return 'neutral';
}

export interface RolePermissions {
  canManageItems: boolean;
  canCreateOrder: boolean;
  noticeMessage: string | null;
}

export function resolveRolePermissions(claims: JwtClaims | null): RolePermissions {
  const role = claims?.role;
  const canManageItems = role === 'admin';
  const canCreateOrder = role === 'admin' || role === 'staff';
  const noticeMessage =
    role === 'viewer'
      ? '현재 열람자 권한입니다. 품목과 주문 현황을 조회할 수 있으며 변경이 필요하면 관리자에게 요청하세요.'
      : role === 'staff'
        ? '현재 담당자 권한입니다. 품목 조회와 주문 생성을 처리할 수 있으며 품목 등록·재고 수정·삭제는 관리자 권한이 필요합니다.'
        : null;

  return { canManageItems, canCreateOrder, noticeMessage };
}
