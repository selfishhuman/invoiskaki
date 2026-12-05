import type { NextConfig } from "next"

const config: NextConfig = {
  skipTrailingSlashRedirect: true,
  devIndicators: false,
  outputFileTracingIncludes: {
    "/api/fixtures": ["./fixtures/*.json"],
    "/api/extract": [
      "./fixtures/*.json",
      "./fixtures/*.txt",
      "./fixtures/*.png",
    ],
  },
}
export default config
