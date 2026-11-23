/**
 * Mengunggah HTML app Siklusku ke bucket privat (spec 2026-11-23, revisi 3).
 *
 * HTML app BERBAYAR dan repo ini PUBLIK, jadi berkasnya tidak pernah di-commit.
 * Salinan kerjanya ada di `web/.siklusku/siklusku.html` (gitignored), dan
 * yang dibaca route `/siklusku` adalah objek `siklusku/siklusku.html` di bucket
 * `produk-berkas`. Setiap perubahan isi app = jalankan skrip ini lagi; route
 * memakai isi baru paling lambat 5 menit kemudian (memo per instans).
 *
 * Berkas yang gagal `periksaHtmlSiklusku` DITOLAK sebelum dikirim — misalnya
 * yang masih memuat font Google atau rujukan aset di akar situs.
 *
 * Tanpa `--ya` skrip hanya memeriksa dan menyebut targetnya. Target diambil
 * dari env: `.env.local` (instans lokal) bila tidak ada env proses. Ke proyek
 * lain, kirim URL dan service role key-nya sebagai env proses, karena dotenv
 * tidak menimpa env yang sudah terpasang:
 *
 *   npx tsx scripts/siklusku-unggah.ts                       # periksa saja
 *   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=<service role> \
 *     npx tsx scripts/siklusku-unggah.ts .siklusku/siklusku.html --ya
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { periksaHtmlSiklusku } from "../src/lib/siklusku/periksa-html";
import { BUCKET_SIKLUSKU, OBJEK_SIKLUSKU } from "../src/lib/siklusku/isi-app";

config({ path: [".env.local", ".env"] });

const argumen = process.argv.slice(2);
const kirim = argumen.includes("--ya");
const berkas = argumen.find((a) => !a.startsWith("--")) ?? ".siklusku/siklusku.html";

if (!existsSync(berkas)) {
  console.error(`Berkas tidak ada: ${berkas}`);
  process.exit(1);
}
const html = readFileSync(berkas, "utf8");
const publik = path.resolve("public");
const pelanggaran = periksaHtmlSiklusku(html, (url) => existsSync(path.join(publik, url)));
if (pelanggaran.length) {
  console.error(`DITOLAK — ${berkas} melanggar ${pelanggaran.length} aturan:`);
  for (const p of pelanggaran) console.error(`  - ${p}`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !kunci) {
  console.error("NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY kosong.");
  process.exit(1);
}
const target = `${new URL(url).host} → ${BUCKET_SIKLUSKU}/${OBJEK_SIKLUSKU}`;
console.log(`Lolos pemeriksaan: ${berkas} (${Buffer.byteLength(html)} byte)`);
if (!kirim) {
  console.log(`Target: ${target}\nTambahkan --ya untuk mengunggah.`);
  process.exit(0);
}

// Dibungkus fungsi: tsx di repo ini mengompilasi ke CJS, tanpa top-level await.
void (async () => {
  const { error } = await createClient(url, kunci, { auth: { persistSession: false } })
    .storage.from(BUCKET_SIKLUSKU)
    .upload(OBJEK_SIKLUSKU, html, { upsert: true, contentType: "text/html; charset=utf-8" });
  if (error) {
    console.error(`Gagal mengunggah ke ${target}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Terunggah: ${target}`);
})();
