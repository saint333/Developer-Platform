import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@developer-platform/ui", "@developer-platform/layouts"],
};

export default nextConfig;
