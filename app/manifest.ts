import type { MetadataRoute } from "next"
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "InvoisKaki",
    short_name: "InvoisKaki",
    description: "Local Malaysian invoicing demo",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f7faf7",
    theme_color: "#103a39",
    icons: [192, 512].map((size) => ({
      src: "/brand/icon-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
      purpose: "any",
    })),
  }
}
