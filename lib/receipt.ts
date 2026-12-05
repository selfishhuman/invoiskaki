import { z } from "zod"
export const ReceiptMime = z.enum(["image/png","image/jpeg","application/pdf"])
export type ReceiptFile = { mime: z.infer<typeof ReceiptMime>; bytes: Uint8Array }
