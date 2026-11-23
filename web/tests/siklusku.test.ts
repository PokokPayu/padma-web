/**
 * Siklusku (spec 2026-11-23, revisi 2) — hal-hal yang buta bagi pengujian manual.
 *
 * Kegagalan di berkas ini tidak terlihat saat app diklik: ikon yang ukurannya
 * tidak cocok dengan manifest hanya memunculkan peringatan di DevTools, berkas
 * pra-cache yang hilang membuat SW gagal terpasang tanpa pesan apa pun di
 * layar, dan font Google yang tersisa tetap tampak benar padahal melanggar
 * janji "tidak dikirim ke pihak mana pun".
 */
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import nextConfig from "../next.config";
import { config as konfigProxy } from "@/proxy";
import { PATH_SIKLUSKU } from "@/lib/siklusku/akses";

const AKAR = path.resolve(__dirname, "..");
const PUBLIK = path.join(AKAR, "public");

const baca = (relAkar: string): string => readFileSync(path.join(AKAR, relAkar), "utf8");
const adaDiPublik = (url: string): boolean => existsSync(path.join(PUBLIK, url));
/** Lebar×tinggi dari chunk IHDR — byte 16..23 setiap PNG. */
const ukuranPng = (url: string): string => {
  const b = readFileSync(path.join(PUBLIK, url));
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

describe("manifest Siklusku", () => {
  const m = JSON.parse(baca("public/siklusku/manifest.webmanifest"));
  it("id dan start_url /siklusku, scope seluruh situs", () => {
    expect(m.id).toBe("/siklusku");
    expect(m.start_url).toBe("/siklusku");
    expect(m.scope).toBe("/");
    expect(m.display).toBe("standalone");
  });
  it("ikon 192, 512, dan maskable 512 ada dengan ukuran sesuai deklarasi", () => {
    const daftar = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}|${i.purpose}`).sort();
    expect(daftar).toEqual(["192x192|any", "512x512|any", "512x512|maskable"]);
    for (const i of m.icons) {
      expect(adaDiPublik(i.src), i.src).toBe(true);
      expect(ukuranPng(i.src)).toBe(i.sizes);
    }
  });
});

describe("ikon halaman Siklusku", () => {
  it("favicon 48x48 dan apple-touch-icon 180x180", () => {
    expect(ukuranPng("/siklusku/favicon.png")).toBe("48x48");
    expect(ukuranPng("/siklusku/apple-touch-icon.png")).toBe("180x180");
  });
});

describe("service worker Siklusku", () => {
  it("setiap berkas pra-cache statis ada di public", () => {
    const jalur = [...baca("public/siklusku/sw.js").matchAll(/["'](\/siklusku\/[^"']+)["']/g)].map((x) => x[1]);
    expect(jalur.length).toBeGreaterThanOrEqual(11);
    for (const p of jalur) expect(adaDiPublik(p), p).toBe(true);
  });
});

describe("gerbang tidak bisa dilewati lewat berkas publik", () => {
  it("tidak ada berkas HTML di public/siklusku", () => {
    expect(readdirSync(path.join(PUBLIK, "siklusku")).filter((f) => f.endsWith(".html"))).toEqual([]);
  });
});

describe("next.config untuk Siklusku", () => {
  it("sw.js boleh mengendalikan /siklusku", async () => {
    const sw = (await nextConfig.headers!()).find((h) => h.source === "/siklusku/sw.js");
    expect(sw?.headers).toEqual(expect.arrayContaining([{ key: "Service-Worker-Allowed", value: PATH_SIKLUSKU }]));
  });
  it("subdomain dialihkan sementara ke /siklusku", async () => {
    expect(await nextConfig.redirects!()).toEqual(expect.arrayContaining([{
      source: "/:path*",
      has: [{ type: "host", value: "siklusku.padmawellnessid.com" }],
      destination: "https://padmawellnessid.com/siklusku",
      permanent: false,
    }]));
  });
});

describe("proxy dan Siklusku", () => {
  // Pendekatan: matcher Next dikompilasi path-to-regexp; untuk pola grup-regex ini, RegExp setara.
  const pola = new RegExp(`^${konfigProxy.matcher[0]}$`);
  it.each(["/siklusku/sw.js", "/siklusku/manifest.webmanifest", "/siklusku/fonts/a.woff2"])(
    "aset %s dilewati", (p) => expect(pola.test(p)).toBe(false));
  it.each(["/siklusku", "/masuk", "/passport/produk"])(
    "%s tetap diproses (sesi disegarkan)", (p) => expect(pola.test(p)).toBe(true));
});
