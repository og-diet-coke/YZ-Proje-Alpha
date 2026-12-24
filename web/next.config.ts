import type { NextConfig } from "next";

/** Tarayıcı güvenlik başlıkları (güvenlik kontrol listesi, 2026-12-24).
 *  CSP betikleri kısıtlamaz (Next.js satır içi betik kullanır); yalnızca çerçeveleme, form hedefi, <base> ve eklentileri kapatır. */
const GUVENLIK_BASLIKLARI = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Render/Vercel dışı barındırmada tek klasörlük çıktı (Docker) için: output: "standalone"
  async headers() {
    return [{ source: "/:path*", headers: GUVENLIK_BASLIKLARI }];
  },
};

export default nextConfig;
