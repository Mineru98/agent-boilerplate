const MUTATING_TOOLS = new Set([
  'create_order',
  'update_order_status',
  'create_item',
  'update_item_stock',
]);

export function isMutatingTool(toolName: string): boolean {
  return MUTATING_TOOLS.has(toolName);
}
