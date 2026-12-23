import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A change made with no connection waits for it, rather than failing (offline-notice.tsx says so).
    useOffline: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // No other site may show CommonBoard inside its own page, where a click meant for that page
          // could press Allow or Archive here.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // A card's or board's address stays out of the links people follow from it.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
