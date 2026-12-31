import { wgslTurbopackRule } from "@vgpu/wgsl/next";
import type { NextConfig } from "next";

/** Where the site was while the app was called Traylit. Links to it are on Product Hunt, YouTube and elsewhere. */
const BEFORE = ["traylit.pranshubasak.site", "traylit.vercel.app"];

const nextConfig: NextConfig = {
  // Each page goes to the same one here. What follows the question mark, such as the label of a link, goes along.
  redirects: () =>
    BEFORE.map((value) => ({
      source: "/:path*",
      has: [{ type: "host" as const, value }],
      destination: "https://bloodtray.pranshubasak.site/:path*",
      permanent: true,
    })),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
      "*.wgsl": wgslTurbopackRule({ minify: true }),
    },
  },
};

export default nextConfig;
