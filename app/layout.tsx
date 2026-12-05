import type { Metadata, Viewport } from "next"
import { Shell } from "./shell"
import { Worker } from "./worker"
export const viewport: Viewport = {
  themeColor: "#103a39",
  width: "device-width",
  initialScale: 1,
}
import "./style.css"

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
