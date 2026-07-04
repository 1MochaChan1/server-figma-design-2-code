import { z } from "zod";

// --- TypeScript interfaces ---

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a?: number;
}

export interface Fill {
  type: "solid" | "gradient" | "image";
  color?: RGBA;
  opacity?: number;
  gradientStops?: { position: number; color: RGBA }[];
  imageUrl?: string;
}

export interface Stroke {
  color: RGBA;
  weight: number;
  align?: "center" | "inside" | "outside";
  dashPattern?: number[];
}

export interface Effect {
  type: "drop_shadow" | "inner_shadow" | "layer_blur" | "background_blur";
  offset?: { x: number; y: number };
  radius: number;
  color?: RGBA;
  spread?: number;
  visible?: boolean;
}

export type CornerRadius = number | { tl: number; tr: number; br: number; bl: number };

export interface Layout {
  mode: "none" | "horizontal" | "vertical";
  gap: number;
  padding: { top: number; right: number; bottom: number; left: number };
  mainAxisAlign?: "start" | "center" | "end" | "space_between";
  crossAxisAlign?: "start" | "center" | "end" | "stretch";
  wrap?: boolean;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: "left" | "center" | "right" | "justify";
  fills?: Fill[];
  textDecoration?: "none" | "underline" | "strikethrough";
}

export interface BaseNode {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity?: number;
  visible?: boolean;
}

export interface PenFrame extends BaseNode {
  type: "frame";
  layout?: Layout;
  fills?: Fill[];
  strokes?: Stroke[];
  effects?: Effect[];
  cornerRadius?: CornerRadius;
  clipContent?: boolean;
  children: PenNode[];
}

export interface PenText extends BaseNode {
  type: "text";
  characters: string;
  style: TextStyle;
}

export interface PenRectangle extends BaseNode {
  type: "rectangle";
  fills?: Fill[];
  strokes?: Stroke[];
  effects?: Effect[];
  cornerRadius?: CornerRadius;
}

export interface PenEllipse extends BaseNode {
  type: "ellipse";
  fills?: Fill[];
  strokes?: Stroke[];
  effects?: Effect[];
}

export interface PenImage extends BaseNode {
  type: "image";
  imageUrl?: string;
  fills?: Fill[];
  cornerRadius?: CornerRadius;
}

export interface PenGroup extends BaseNode {
  type: "group";
  opacity?: number;
  effects?: Effect[];
  children: PenNode[];
}

export type PenNode =
  | PenFrame
  | PenText
  | PenRectangle
  | PenEllipse
  | PenImage
  | PenGroup;

export interface PenBlueprint {
  type: "document";
  name: string;
  children: PenNode[];
  metadata?: {
    canvasWidth?: number;
    canvasHeight?: number;
    exportScale?: number;
  };
}

// --- Zod schemas ---

const rgbaSchema: z.ZodType<RGBA> = z.object({
  r: z.number().min(0).max(1),
  g: z.number().min(0).max(1),
  b: z.number().min(0).max(1),
  a: z.number().min(0).max(1).optional(),
});

const fillSchema: z.ZodType<Fill> = z.object({
  type: z.enum(["solid", "gradient", "image"]),
  color: rgbaSchema.optional(),
  opacity: z.number().min(0).max(1).optional(),
  gradientStops: z
    .array(
      z.object({
        position: z.number().min(0).max(1),
        color: rgbaSchema,
      })
    )
    .optional(),
  imageUrl: z.string().optional(),
});

const strokeSchema: z.ZodType<Stroke> = z.object({
  color: rgbaSchema,
  weight: z.number(),
  align: z.enum(["center", "inside", "outside"]).optional(),
  dashPattern: z.array(z.number()).optional(),
});

const effectSchema: z.ZodType<Effect> = z.object({
  type: z.enum(["drop_shadow", "inner_shadow", "layer_blur", "background_blur"]),
  offset: z.object({ x: z.number(), y: z.number() }).optional(),
  radius: z.number(),
  color: rgbaSchema.optional(),
  spread: z.number().optional(),
  visible: z.boolean().optional(),
});

const cornerRadiusSchema: z.ZodType<CornerRadius> = z.union([
  z.number(),
  z.object({
    tl: z.number(),
    tr: z.number(),
    br: z.number(),
    bl: z.number(),
  }),
]);

const layoutSchema: z.ZodType<Layout> = z.object({
  mode: z.enum(["none", "horizontal", "vertical"]),
  gap: z.number(),
  padding: z.object({
    top: z.number(),
    right: z.number(),
    bottom: z.number(),
    left: z.number(),
  }),
  mainAxisAlign: z
    .enum(["start", "center", "end", "space_between"])
    .optional(),
  crossAxisAlign: z.enum(["start", "center", "end", "stretch"]).optional(),
  wrap: z.boolean().optional(),
});

const textStyleSchema: z.ZodType<TextStyle> = z.object({
  fontFamily: z.string(),
  fontSize: z.number(),
  fontWeight: z.number(),
  lineHeight: z.number().optional(),
  letterSpacing: z.number().optional(),
  textAlign: z.enum(["left", "center", "right", "justify"]).optional(),
  fills: z.array(fillSchema).optional(),
  textDecoration: z.enum(["none", "underline", "strikethrough"]).optional(),
});

const baseNodeSchema = z.object({
  id: z.string(),
  name: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  opacity: z.number().min(0).max(1).optional(),
  visible: z.boolean().optional(),
});

// Non-recursive leaf schemas
const penTextSchema: z.ZodType<PenText> = baseNodeSchema.extend({
  type: z.literal("text"),
  characters: z.string(),
  style: textStyleSchema,
});

const penRectangleSchema: z.ZodType<PenRectangle> = baseNodeSchema.extend({
  type: z.literal("rectangle"),
  fills: z.array(fillSchema).optional(),
  strokes: z.array(strokeSchema).optional(),
  effects: z.array(effectSchema).optional(),
  cornerRadius: cornerRadiusSchema.optional(),
});

const penEllipseSchema: z.ZodType<PenEllipse> = baseNodeSchema.extend({
  type: z.literal("ellipse"),
  fills: z.array(fillSchema).optional(),
  strokes: z.array(strokeSchema).optional(),
  effects: z.array(effectSchema).optional(),
});

const penImageSchema: z.ZodType<PenImage> = baseNodeSchema.extend({
  type: z.literal("image"),
  imageUrl: z.string().optional(),
  fills: z.array(fillSchema).optional(),
  cornerRadius: cornerRadiusSchema.optional(),
});

// Recursive schemas using forward declaration
let penNodeSchema: z.ZodType<PenNode>;
let penFrameSchema: z.ZodType<PenFrame>;
let penGroupSchema: z.ZodType<PenGroup>;

penFrameSchema = baseNodeSchema.extend({
  type: z.literal("frame"),
  layout: layoutSchema.optional(),
  fills: z.array(fillSchema).optional(),
  strokes: z.array(strokeSchema).optional(),
  effects: z.array(effectSchema).optional(),
  cornerRadius: cornerRadiusSchema.optional(),
  clipContent: z.boolean().optional(),
  children: z.lazy(() => z.array(penNodeSchema)),
});

penGroupSchema = baseNodeSchema.extend({
  type: z.literal("group"),
  opacity: z.number().min(0).max(1).optional(),
  effects: z.array(effectSchema).optional(),
  children: z.lazy(() => z.array(penNodeSchema)),
});

penNodeSchema = z.lazy(() =>
  z.union([
    penFrameSchema,
    penTextSchema,
    penRectangleSchema,
    penEllipseSchema,
    penImageSchema,
    penGroupSchema,
  ])
);

export const penBlueprintSchema: z.ZodType<PenBlueprint> = z.object({
  type: z.literal("document"),
  name: z.string(),
  children: z.array(penNodeSchema),
  metadata: z
    .object({
      canvasWidth: z.number().optional(),
      canvasHeight: z.number().optional(),
      exportScale: z.number().optional(),
    })
    .optional(),
});
