import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen is per-user and per-workspace, so pages render on each request.
  serverExternalPackages: ["@node-rs/argon2", "pg", "pg-boss"],
  poweredByHeader: false,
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
