import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@saint333/ui", "@saint333/layouts"],
};

export default nextConfig;
