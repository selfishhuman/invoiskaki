"use client"
import { useCallback, useEffect, useState } from "react"
import { z } from "zod"
import { ApiError } from "@/lib/schemas"
export async function api<T extends z.ZodType>(
  path: string,
  schema: T,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
  allowLive = false,
): Promise<z.output<T>> {
  const form = data instanceof FormData
  const res = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: {
      ...(form ? {} : { "Content-Type": "application/json" }),
      ...(allowLive ? { "x-invoiskaki-live": "1" } : {}),
    },
    body: form ? data : JSON.stringify(data),
    signal,
  })
  const payload: unknown = await res.json()
  if (!res.ok) throw Error(ApiError.parse(payload).error.code)
  return schema.parse(payload)
}
export function useResource<T extends z.ZodType>(
  path: string,
  schema: T,
  epoch = 0,
) {
  const [tick, reload] = useState(0)
  const [state, set] = useState<{
    key: string
    data?: z.output<T>
    error?: string
  }>({ key: "" })
  const key = [path, tick, epoch].join(":")
  useEffect(() => {
    const ac = new AbortController()
    api(path, schema, "GET", undefined, ac.signal)
      .then((data) => {
        if (!ac.signal.aborted) set({ key, data })
      })
      .catch((e) => {
        if (!ac.signal.aborted)
          set({ key, error: e instanceof Error ? e.message : "ERROR" })
      })
    return () => ac.abort()
  }, [key, path, schema])
  return {
    ...(state.key === key ? state : {}),
    retry: useCallback(() => reload((n) => n + 1), []),
  }
}
