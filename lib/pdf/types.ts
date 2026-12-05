import { z } from "zod"
export const ink = "#103A39",
  teal = "#00695C",
  muted = "#505E60",
  mint = "#E0FAEC",
  paper = "#F7FAF7",
  orange = "#FFBC6B"
export const WIDTH = 595.28,
  HEIGHT = 841.89
const color = z.string().regex(/^#[A-F0-9]{6}$/)
const pos = { x: z.number(), y: z.number() }
const draw = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("text"),
    ...pos,
    s: z.string(),
    size: z.number(),
    bold: z.boolean(),
    color,
    width: z.number(),
  }),
  z.object({
    kind: z.literal("rect"),
    ...pos,
    w: z.number(),
    h: z.number(),
    color,
  }),
  z.object({ kind: z.literal("logo"), ...pos, size: z.number() }),
])
export type Draw = z.infer<typeof draw>
export const Preview = z.object({
  pages: z.array(z.array(draw)).min(1),
  filename: z.string(),
  base64: z.string().min(1),
})
