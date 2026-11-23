/**
 * Pemeriksa HTML Siklusku (spec 2026-11-23, revisi 3).
 *
 * HTML app berbayar tidak lagi ada di repo publik ini — ia hidup di bucket
 * privat. Pemeriksaan yang dulu dijalankan uji atas berkas repo kini dijalankan
 * skrip unggah SEBELUM berkas dikirim, lewat fungsi murni ini. Uji di sini
 * mengunci fungsinya dengan potongan HTML buatan; satu uji tambahan memeriksa
 * salinan kerja lokal (`web/.siklusku/`, gitignored) bila ada di mesin ini.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { periksaHtmlSiklusku } from "@/lib/siklusku/periksa-html";

const ASET = new Set(["/siklusku/manifest.webmanifest", "/siklusku/sw.js", "/siklusku/favicon.png"]);
const ada = (p: string) => ASET.has(p);

const BAIK = `<link rel="manifest" href="/siklusku/manifest.webmanifest">
<link rel="icon" href="/siklusku/favicon.png">
<a href="https://instagram.com/padmawellness.id">ig</a> <a href="https://padmawellnessid.com">situs</a>
<script>const NS="http://www.w3.org/2000/svg"; // komentar biasa
navigator.serviceWorker.register('/siklusku/sw.js',{scope:'/siklusku'}).catch(()=>{});</script>`;

describe("periksaHtmlSiklusku", () => {
  it("HTML yang benar tidak punya pelanggaran", () => {
    expect(periksaHtmlSiklusku(BAIK, ada)).toEqual([]);
  });

  it.each([
    ["font Google lewat https", `<link href="https://fonts.googleapis.com/css2?family=X" rel="stylesheet">`, "fonts.googleapis.com"],
    ["URL tanpa protokol", `<style>@font-face{src:url(//fonts.gstatic.com/a.woff2)}</style>`, "fonts.gstatic.com"],
    ["skrip pihak ketiga", `<script src="https://cdn.example.com/x.js"></script>`, "cdn.example.com"],
  ])("menolak %s", (_, tambahan, host) => {
    const hasil = periksaHtmlSiklusku(BAIK + tambahan, ada);
    expect(hasil.some((p) => p.includes(host))).toBe(true);
  });

  it("menolak rujukan /siklusku/… yang tidak ada di public", () => {
    const hasil = periksaHtmlSiklusku(BAIK + `<img src="/siklusku/hilang.png">`, ada);
    expect(hasil.some((p) => p.includes("/siklusku/hilang.png"))).toBe(true);
  });

  it("menolak rujukan aset di akar situs", () => {
    const hasil = periksaHtmlSiklusku(BAIK.replace("/siklusku/manifest.webmanifest", "/manifest.webmanifest"), ada);
    expect(hasil.some((p) => p.includes("/manifest.webmanifest"))).toBe(true);
  });

  it.each([
    ["tanpa pendaftaran SW", BAIK.replace(/navigator\.serviceWorker\.register\([^)]*\)/, "")],
    ["scope SW salah", BAIK.replace("{scope:'/siklusku'}", "{scope:'/siklusku/'}")],
    ["tanpa manifest", BAIK.replace(`<link rel="manifest" href="/siklusku/manifest.webmanifest">`, "")],
  ])("menolak %s", (_, html) => {
    expect(periksaHtmlSiklusku(html, ada).length).toBeGreaterThan(0);
  });
});

const LOKAL = path.resolve(__dirname, "../.siklusku/siklusku.html");
const PUBLIK = path.resolve(__dirname, "../public");

describe("salinan kerja lokal Siklusku", () => {
  it.skipIf(!existsSync(LOKAL))("lolos pemeriksaan terhadap aset di public/", () => {
    const html = readFileSync(LOKAL, "utf8");
    expect(periksaHtmlSiklusku(html, (p) => existsSync(path.join(PUBLIK, p)))).toEqual([]);
  });
});
