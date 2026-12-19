import { z } from 'zod';

export const A2UI_STANDARD_CATALOG_ID = 'erp.tds.v1' as const;

export const A2UI_COMPONENT_TYPES = [
  'Card',
  'Column',
  'Row',
  'Text',
  'Badge',
  'Metric',
  'ListRow',
  'Select',
  'Input',
  'Button',
  'Divider',
  'Callout',
] as const;

export type A2uiComponentType = (typeof A2UI_COMPONENT_TYPES)[number];

export const A2uiMotionPresetSchema = z.enum(['spring-up', 'fade-scale', 'slide-left', 'none']);
export type A2uiMotionPreset = z.infer<typeof A2uiMotionPresetSchema>;

export const A2uiSurfaceMotionSchema = z.object({
  preset: A2uiMotionPresetSchema.default('spring-up'),
  staggerMs: z.number().int().min(0).max(200).default(45),
});
export type A2uiSurfaceMotion = z.infer<typeof A2uiSurfaceMotionSchema>;

export const A2uiComponentMotionSchema = z.object({
  enter: z.enum(['fade-up', 'scale-in', 'slide-in', 'none']).optional(),
  delayMs: z.number().int().min(0).max(1000).optional(),
});
export type A2uiComponentMotion = z.infer<typeof A2uiComponentMotionSchema>;

export const A2uiPathBindingSchema = z.object({
  '@path': z.string().min(1),
});
export type A2uiPathBinding = z.infer<typeof A2uiPathBindingSchema>;

export function isA2uiPathBinding(value: unknown): value is A2uiPathBinding {
  return (
    typeof value === 'object' &&
    value !== null &&
    '@path' in value &&
    typeof (value as Record<string, unknown>)['@path'] === 'string'
  );
}

export const A2uiComponentNodeSchema = z.object({
  id: z.string().min(1),
  component: z.enum(A2UI_COMPONENT_TYPES),
  children: z.array(z.string().min(1)).optional(),
  props: z.record(z.unknown()).optional(),
  motion: A2uiComponentMotionSchema.optional(),
});
export type A2uiComponentNode = z.infer<typeof A2uiComponentNodeSchema>;

export const A2uiCreateSurfaceMessageSchema = z.object({
  type: z.literal('createSurface'),
  surfaceId: z.string().min(1),
  catalogId: z.string().min(1).default(A2UI_STANDARD_CATALOG_ID),
  rootId: z.string().min(1),
  title: z.string().optional(),
  motion: A2uiSurfaceMotionSchema.optional(),
  components: z.array(A2uiComponentNodeSchema).optional(),
  dataModel: z.record(z.unknown()).optional(),
});

export const A2uiUpdateComponentsMessageSchema = z.object({
  type: z.literal('updateComponents'),
  surfaceId: z.string().min(1),
  components: z.array(A2uiComponentNodeSchema).min(1),
});

export const A2uiUpdateDataModelMessageSchema = z.object({
  type: z.literal('updateDataModel'),
  surfaceId: z.string().min(1),
  path: z.string().min(1).optional(),
  value: z.unknown(),
  mode: z.enum(['merge', 'replace']).default('merge'),
});

export const A2uiDeleteSurfaceMessageSchema = z.object({
  type: z.literal('deleteSurface'),
  surfaceId: z.string().min(1),
});

export const A2uiMessageSchema = z.discriminatedUnion('type', [
  A2uiCreateSurfaceMessageSchema,
  A2uiUpdateComponentsMessageSchema,
  A2uiUpdateDataModelMessageSchema,
  A2uiDeleteSurfaceMessageSchema,
]);
export type A2uiMessage = z.infer<typeof A2uiMessageSchema>;

export const A2uiActionPayloadSchema = z.object({
  surfaceId: z.string().min(1),
  actionName: z.string().min(1),
  targetTool: z.string().min(1).optional(),
  context: z.record(z.unknown()).optional(),
  dataModel: z.record(z.unknown()).optional(),
  summaryText: z.string().optional(),
});
export type A2uiActionPayload = z.infer<typeof A2uiActionPayloadSchema>;

export interface A2uiSurfaceState {
  surfaceId: string;
  catalogId: string;
  rootId: string;
  title?: string;
  motion?: A2uiSurfaceMotion;
  components: Record<string, A2uiComponentNode>;
  dataModel: Record<string, unknown>;
  status?: 'active' | 'confirmed' | 'cancelled';
  resolvedSummary?: string;
  revision: number;
}
