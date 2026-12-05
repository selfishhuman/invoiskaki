import { readFile } from "node:fs/promises"
import path from "node:path"
import manifest from "@/fixtures/manifest.json"
import { Workspace } from "./workspace"

export default async function Home() {
  const sources = Object.fromEntries(await Promise.all(
    manifest.filter(f => f.input.kind === "text").map(async f => [
      f.id, await readFile(path.join(process.cwd(), "fixtures", f.input.file), "utf8"),
    ] as const),
  ))
  return <Workspace sources={sources} />
}
