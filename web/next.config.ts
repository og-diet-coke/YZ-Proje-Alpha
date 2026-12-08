import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Render/Vercel dışı barındırmada tek klasörlük çıktı (Docker) için: output: "standalone"
};

export default nextConfig;
