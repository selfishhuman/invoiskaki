import { liveEnabled } from "@/lib/extract/provider"
import { Workspace } from "./workspace"

export const dynamic = "force-dynamic"

export default function Home() {
  return <Workspace liveAvailable={liveEnabled()} />
}
