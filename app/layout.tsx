import type { Metadata, Viewport } from "next"
import { Shell } from "./shell"
import { Worker } from "./worker"
export const viewport: Viewport = {
  themeColor: "#f0f4f7",
  width: "device-width",
  initialScale: 1,
}
import "./style.css"
import "./mobile-reference.css"

export const metadata: Metadata = {
  title: "InvoisKaki · Demo",
  description: "From chat to invoice.",
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
        <Worker />
      </body>
    </html>
  )
}
