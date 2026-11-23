/**
 * Pemeriksa HTML app Siklusku (spec 2026-11-23, revisi 3) — fungsi murni.
 *
 * HTML app berbayar tidak ada di repo (repo ini publik); ia hidup di bucket
 * privat dan dikirim lewat `scripts/siklusku-unggah.ts`. Skrip itu menolak
 * berkas yang gagal di sini, karena pelanggaran berikut tidak terlihat saat app
 * diklik:
 *
 * - origin pihak ketiga, termasuk bentuk tanpa protokol `//host` — font Google
 *   yang tersisa tetap tampak benar di layar, padahal app berjanji "tidak
 *   dikirim ke pihak mana pun";
 * - rujukan `/siklusku/…` yang tidak ada di `public/` — SW gagal memasang
 *   pra-cache tanpa pesan apa pun;
 * - rujukan aset di akar situs (`/sw.js`, `/manifest.webmanifest`, …);
 * - SW yang tidak didaftarkan persis dengan scope `/siklusku` — halaman tak
 *   pernah dikendalikan SW, dan kegagalannya hanya terlihat di DevTools.
 *
 * Memulangkan daftar pelanggaran (bahasa manusia); kosong berarti lolos.
 */
const HOST_DIIZINKAN = new Set(["instagram.com", "padmawellnessid.com", "www.w3.org"]);
const ASET_AKAR = /["'(]\/(manifest\.webmanifest|sw\.js|favicon\.png|apple-touch-icon\.png)["')]/g;
const DAFTAR_SW = /register\(\s*'\/siklusku\/sw\.js'\s*,\s*\{\s*scope:\s*'([^']+)'\s*\}\s*\)/;
const MANIFEST = /<link[^>]+rel=["']manifest["'][^>]+href=["']\/siklusku\/manifest\.webmanifest["']/;

export function periksaHtmlSiklusku(html: string, adaAset: (url: string) => boolean): string[] {
  const pelanggaran: string[] = [];

  // `(?:https?:)?//host` — host harus berbentuk nama domain, supaya komentar
  // JS `// …` dan regex di dalam skrip app tidak terbaca sebagai URL.
  const host = new Set(
    [...html.matchAll(/(?:https?:)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/gi)].map((m) => m[1].toLowerCase()),
  );
  for (const h of host) {
    if (!HOST_DIIZINKAN.has(h)) pelanggaran.push(`memuat origin pihak ketiga: ${h}`);
  }

  for (const [, url] of html.matchAll(/["'(](\/siklusku\/[^"')\s]+)/g)) {
    if (!adaAset(url)) pelanggaran.push(`rujukan tidak ada di public/: ${url}`);
  }

  for (const [, berkas] of html.matchAll(ASET_AKAR)) {
    pelanggaran.push(`rujukan aset di akar situs: /${berkas} (harus /siklusku/${berkas})`);
  }

  const sw = html.match(DAFTAR_SW);
  if (!sw) pelanggaran.push("SW tidak didaftarkan dengan register('/siklusku/sw.js',{scope:'/siklusku'})");
  else if (sw[1] !== "/siklusku") pelanggaran.push(`scope SW harus '/siklusku', bukan '${sw[1]}'`);

  if (!MANIFEST.test(html)) pelanggaran.push('tidak ada <link rel="manifest" href="/siklusku/manifest.webmanifest">');

  return pelanggaran;
}
