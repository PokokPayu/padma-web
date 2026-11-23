import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // JEBAKAN: Next mengalihkan `/siklusku/` ke `/siklusku`, sedangkan
        // scope bawaan SW di `/siklusku/sw.js` adalah `/siklusku/` — yang
        // TIDAK mencakup `/siklusku`. Tanpa izin ini halaman app tidak pernah
        // dikendalikan SW: tidak bisa dibuka offline dan Chrome tidak
        // menawarkan instal, dan kegagalannya hanya terlihat di DevTools.
        source: "/siklusku/sw.js",
        headers: [{ key: "Service-Worker-Allowed", value: "/siklusku" }],
      },
    ];
  },

  async redirects() {
    return [
      {
        // Tautan pendek untuk Instagram. Sementara, bukan permanen: 308
        // disimpan peramban tanpa batas waktu, jadi tujuan yang keliru tidak
        // bisa diralat lagi bagi yang sudah pernah membukanya.
        source: "/:path*",
        has: [{ type: "host", value: "siklusku.padmawellnessid.com" }],
        destination: "https://padmawellnessid.com/siklusku",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
