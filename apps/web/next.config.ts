import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@babycare/domain",
    "@babycare/types",
    "@babycare/validation",
    "@babycare/supabase-client",
  ],
};

export default nextConfig;
