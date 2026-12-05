import type { Metadata } from "next"
import "./style.css"

export const metadata: Metadata = {
  title: "InvoisKaki · Demo",
  description: "From chat to invoice.",
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
