import type { McpToolDescriptor } from '@repo/shared-types';

export async function fetchAllowedTools(
  agentApi: string,
  token: string,
): Promise<McpToolDescriptor[]> {
  const res = await fetch(`${agentApi}/mcp/tools`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    ok: boolean;
    data?: { tools: McpToolDescriptor[] };
  };
  return json.data?.tools ?? [];
}
