import type { MetadataRoute } from "next";
import { BRAND } from "./icons/mark";

// What a browser needs to install CommonBoard as an app, and to offer it in the phone's share
// sheet: whatever is shared opens /share with its title, text and link in the address.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CommonBoard",
    short_name: "CommonBoard",
    description: "A board for your own work, and for small teams, with columns that are your own.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: BRAND.canvas,
    theme_color: BRAND.sidebar,
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: {
      action: "/share",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  };
}
