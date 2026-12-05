import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { entry, Fixture } from "./fixture-schema"

async function json(name: string): Promise<unknown> {
  return JSON.parse(
    await readFile(path.join(process.cwd(), "fixtures", name), "utf8"),
  )
}
export async function fixtures(): Promise<Fixture[]> {
  const manifest = z.array(entry).parse(await json("manifest.json"))
  return Promise.all(
    manifest.map(async (item) => {
      const result = Fixture.parse({
        ...item,
        draft: await json(item.expected),
        derivedFields:
          item.id === "05-manglish-chat"
            ? ["totals.subtotal", "totals.total"]
            : [],
      })
      if (result.draft.source !== item.input.source)
        throw new Error("Fixture source mismatch")
      return result
    }),
  )
}
