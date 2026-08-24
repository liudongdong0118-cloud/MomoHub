import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  productionBrowserSourceMaps: false,
  serverExternalPackages: ["@prisma/client", "prisma", "bcryptjs", "ioredis", "@aws-sdk/client-s3", "@aws-sdk/s3-request-presigner"],
  outputFileTracingIncludes: {
    "/api/**/*": ["./src/generated/prisma/**/*"],
    "/*": ["./src/generated/prisma/**/*"],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "64mb",
    },
  },
};

export default nextConfig;
