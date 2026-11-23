// Ikon PWA Siklusku (spec 2026-11-23) — cincin siklus dari sampul app,
// diskalakan ke persegi berlatar hijau tua.
//
// Geometri disalin dari `coverArt` di src/app/siklusku/siklusku.html
// (viewBox 200: r=72, stroke 22, celah 1.6) dan dinyatakan sebagai pecahan
// sisi supaya tetap sama di setiap ukuran. Varian maskable memakai skala 0.72
// agar seluruh cincin jatuh di dalam zona aman 40% yang tidak pernah dipotong
// launcher Android.
//
// Jalankan dari folder web/:
//   node scripts/siklusku-ikon.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const TUJUAN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/siklusku");

// [warna, hari] dari pukul 12 searah jarum jam: menstruasi, folikular, ovulasi, luteal.
const FASE = [["#A3283A", 5], ["#4F8A6B", 8], ["#C9A24A", 1], ["#6E4F7E", 14]];
const HARI = 28;

function ikonSvg(sisi, skala) {
  const c = sisi / 2;
  const r = 0.36 * sisi * skala;
  const tebal = 0.11 * sisi * skala;
  const celah = 0.008 * sisi * skala;
  const keliling = 2 * Math.PI * r;
  let mulai = 0;
  const busur = FASE.map(([warna, hari]) => {
    const panjang = (keliling * hari) / HARI - celah;
    const sudut = -90 + (mulai / keliling) * 360;
    mulai += (keliling * hari) / HARI;
    return `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${warna}" stroke-width="${tebal}"
      stroke-dasharray="${panjang} ${keliling}" transform="rotate(${sudut} ${c} ${c})"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sisi}" height="${sisi}" viewBox="0 0 ${sisi} ${sisi}">
    <rect width="${sisi}" height="${sisi}" fill="#143D30"/>${busur.join("")}</svg>`;
}

const KELUARAN = [
  ["favicon.png", 48, 1],
  ["apple-touch-icon.png", 180, 1],
  ["icon-192.png", 192, 1],
  ["icon-512.png", 512, 1],
  ["icon-maskable-512.png", 512, 0.72],
];

for (const [berkas, sisi, skala] of KELUARAN) {
  await sharp(Buffer.from(ikonSvg(sisi, skala))).png().toFile(path.join(TUJUAN, berkas));
  console.log(`${berkas} ${sisi}x${sisi}`);
}
