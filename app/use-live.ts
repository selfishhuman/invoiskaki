"use client"
import { z } from "zod"
import { useResource } from "./client"
const mode = z.strictObject({ live: z.boolean() })
export const useLive = () =>
  useResource("capture-mode", mode).data?.live === true
