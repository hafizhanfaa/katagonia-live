import type { NextConfig } from "next";
import { version } from "./package.json";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Ditulis di laporan masalah: "1.0.0" di package.json menjadi "1.0".
  env: { APP_VERSION: version.replace(/\.0$/, "") },
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    "/": ["./src/beranda/index.html"],
    "/acara/[id]/unduh/[format]": ["./node_modules/@fontsource/plus-jakarta-sans/files/*latin-{400,700}-normal.woff"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        ],
      },
      // Pemutar YouTube di halaman awal menolak jalan kalau tidak tahu alamat situsnya.
      { source: "/", headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] },
      // Gambar dan font web pemasaran jarang berubah. Kalau isinya diganti, ganti juga nama berkasnya.
      { source: "/beranda/assets/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] },
      // Tautan acara tidak boleh masuk hasil pencarian.
      { source: "/a/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
