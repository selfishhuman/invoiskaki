import type { Metadata, Viewport } from "next"
import { Shell } from "./shell"
import { Worker } from "./worker"
export const viewport: Viewport = {
  themeColor: "#171717",
  width: "device-width",
  initialScale: 1,
}
import "./style.css"
import "./workspace-design.css"

export const metadata: Metadata = {
  title: "InvoisKaki · Demo",
  description: "From chat to invoice.",
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <Shell>{children}</Shell>
        <Worker />
      </body>
    </html>
  )
}
