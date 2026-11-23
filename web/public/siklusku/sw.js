// Service worker Siklusku (spec 2026-11-23, revisi 2).
//
// Scope `/siklusku`, diizinkan header `Service-Worker-Allowed` di
// next.config.ts — scope bawaan skrip ini (`/siklusku/`) tidak mencakup
// halaman `/siklusku` itu sendiri.
//
// Halaman app BERGERBANG: hanya pembeli produk Siklusku yang menerimanya.
// Karena itu salinan HTML di cache hanya dipakai saat jaringan gagal atau
// server GANGGUAN (5xx — route menjawab 503 bila Supabase tidak bisa ditanya).
// Respons penolakan dari server (redirect ke halaman produk) diteruskan apa
// adanya dan sekaligus MENGHAPUS salinan itu — begitu akses berakhir dan HP
// sempat online, app juga tidak lagi terbuka saat offline.
//
// Naikkan CACHE setiap kali daftar STATIS atau isinya berubah; aktivasi
// menghapus cache `siklusku-*` versi lain.
const CACHE = "siklusku-v1";
const HALAMAN = "/siklusku";
const STATIS = [
  "/siklusku/manifest.webmanifest",
  "/siklusku/favicon.png",
  "/siklusku/apple-touch-icon.png",
  "/siklusku/icon-192.png",
  "/siklusku/icon-512.png",
  "/siklusku/icon-maskable-512.png",
  "/siklusku/fonts/bricolage-grotesque-latin-opsz-normal.woff2",
  "/siklusku/fonts/atkinson-hyperlegible-latin-400-normal.woff2",
  "/siklusku/fonts/atkinson-hyperlegible-latin-400-italic.woff2",
  "/siklusku/fonts/atkinson-hyperlegible-latin-700-normal.woff2",
  "/siklusku/fonts/atkinson-hyperlegible-latin-700-italic.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(STATIS);
      // `redirect: "manual"`: pengunjung yang ditolak menerima opaqueredirect
      // (status 0), bukan halaman produk yang lalu tersimpan sebagai "app".
      try {
        const res = await fetch(HALAMAN, { redirect: "manual" });
        if (res.status === 200) await cache.put(HALAMAN, res);
      } catch {
        // Offline saat memasang: halaman tersimpan pada navigasi berikutnya.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const nama = await caches.keys();
      await Promise.all(
        nama.filter((n) => n.startsWith("siklusku-") && n !== CACHE).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

async function navigasiHalaman(request) {
  const cache = await caches.open(CACHE);
  let res;
  try {
    res = await fetch(request);
  } catch {
    // Hanya galat jaringan yang jatuh ke salinan — kunci tetap, jadi query
    // seperti `?igsh=…` dari Instagram tidak membuat salinannya tak ditemukan.
    return (await cache.match(HALAMAN)) || Response.error();
  }
  if (res.status === 200) {
    await cache.put(HALAMAN, res.clone());
  } else if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
    await cache.delete(HALAMAN);
  } else if (res.status >= 500) {
    // Gangguan server (route menjawab 503 bila Supabase tidak bisa ditanya)
    // BUKAN penolakan: perlakukan seperti jaringan putus, dan jangan hapus
    // salinan pembeli.
    return (await cache.match(HALAMAN)) || res;
  }
  return res;
}

async function asetStatis(request) {
  const cache = await caches.open(CACHE);
  const ada = await cache.match(request);
  if (ada) return ada;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && url.pathname === HALAMAN) {
    event.respondWith(navigasiHalaman(request));
  } else if (url.pathname.startsWith(`${HALAMAN}/`)) {
    event.respondWith(asetStatis(request));
  }
});
