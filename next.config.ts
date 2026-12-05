import type { NextConfig } from "next"

const config: NextConfig = {
  skipTrailingSlashRedirect: true,
  devIndicators: false,
  outputFileTracingIncludes: { "/api/fixtures": ["./fixtures/*.json"] },
}
export default config
