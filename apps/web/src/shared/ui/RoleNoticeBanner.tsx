export interface RoleNoticeBannerProps {
  message: string;
}

export function RoleNoticeBanner({ message }: RoleNoticeBannerProps) {
  return <div className="role-banner">{message}</div>;
}
