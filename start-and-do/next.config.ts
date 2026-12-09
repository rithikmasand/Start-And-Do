import type { NextConfig } from "next";

const apiOrigin = (process.env.START_AND_DO_API_ORIGIN || "http://127.0.0.1:8000").replace(/\/+$/, "");

const config: NextConfig = {
  devIndicators: false,
  async rewrites() {
    return [{ source: "/api/progress/:path*", destination: `${apiOrigin}/api/progress/:path*` }];
  },
};

export default config;
