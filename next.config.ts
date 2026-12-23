import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  devIndicators: false, // the badge covers the "Sit back" button
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
