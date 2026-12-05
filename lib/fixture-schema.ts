import { z } from "zod"
import { CreateDraft, Source } from "./schemas"
const file = z.string().regex(/^[a-z0-9-]+(?:\.expected)?\.(?:json|txt|png)$/)
export const entry = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  titleMs: z.string(),
  input: z.strictObject({
    kind: z.enum(["text", "image"]),
    file,
    source: Source,
    mime: z.string().optional(),
  }),
  expected: file,
})
export const Fixture = entry.extend(CreateDraft.shape)
export type Fixture = z.infer<typeof Fixture>
