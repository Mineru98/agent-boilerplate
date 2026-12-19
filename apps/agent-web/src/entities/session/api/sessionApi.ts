import type { JwtClaims } from '@repo/shared-types';

export async function fetchCurrentClaims(
  authEndpoint: string,
  token: string,
): Promise<JwtClaims | null> {
  const res = await fetch(`${authEndpoint}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { claims?: JwtClaims };
  return json.claims ?? null;
}
