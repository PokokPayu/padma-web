/**
 * Jalan menuju penyunting BAB & MATERI (`/admin/produk/[id]`).
 *
 * Halaman itu lahir September tanpa satu pun tautan klik ke arahnya: "Ubah"
 * di daftar hanya membuka panel geser berisi data produk, dan "+ Produk baru"
 * memulangkan admin ke daftar. Akibatnya isi produk praktis tidak bisa diisi
 * tanpa mengetik URL — padahal produk tidak bisa ditayangkan sebelum isinya
 * lengkap. Uji ini menagih ketiga pintunya.
 */
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ProdukKelola } from "@/lib/admin/produk-admin";

const ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

const PRODUK: ProdukKelola = {
  id: ID,
  judul: "Panduan Uji Tautan",
  slug: "panduan-uji-tautan",
  deskripsi: "Produk rekaan untuk uji tautan.",
  aktif: false,
  urutan: 0,
  sampulObjek: null,
  masaBerlakuBulan: null,
  sertakanSiklusku: false,
  jenisMateri: [],
  adaIsi: false,
  harga: null,
  hargaCoret: null,
};

vi.mock("@/lib/auth/require-role", () => ({
  requireRole: async () => ({ nama: "Admin Uji", role: "admin" }),
}));

// Data daftar diganti satu baris rekaan: yang diuji di sini TAUTANNYA, bukan
// kueri. Kueri dan RLS-nya sudah dipagari tests/admin-produk.test.ts.
vi.mock("@/lib/admin/produk-admin", async (asli) => ({
  ...(await asli<typeof import("@/lib/admin/produk-admin")>()),
  ambilDaftarProduk: async () => ({ baris: [PRODUK], total: 1 }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/admin/produk",
}));

const { default: ProdukPage } = await import("@/app/admin/produk/page");

async function markup(sp: Record<string, string> = {}) {
  return renderToStaticMarkup(await ProdukPage({ searchParams: Promise.resolve(sp) }));
}

/** Seluruh tag <a> yang menunjuk tepat ke halaman detail produk uji. */
function tautanDetail(m: string): string[] {
  return [...m.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
    .filter(([, href]) => href === `/admin/produk/${ID}`)
    .map(([tag]) => tag);
}

describe("jalan ke penyunting bab & materi", () => {
  it("judul produk di daftar bertaut ke halaman detailnya", async () => {
    const m = await markup();
    const tautan = tautanDetail(m);
    expect(tautan).toHaveLength(1);
    expect(tautan[0]).toContain(PRODUK.judul);
  });

  it('panel "Ubah" punya tautan "Kelola bab & materi" ke halaman detail', async () => {
    const m = await markup({ ubah: ID });
    const tautan = tautanDetail(m);
    // Satu dari judul di tabel, satu dari panel geser.
    expect(tautan).toHaveLength(2);
    expect(tautan.some((t) => t.includes("Kelola bab &amp; materi"))).toBe(true);
  });

  it("produk baru yang tersimpan langsung dibawa ke halaman isinya", () => {
    // Tidak dirender: navigasinya terjadi di dalam server action yang
    // dijalankan klien. Yang ditagih: cabang produk BARU memakai id kembalian
    // simpanProduk, bukan `hrefTutup` milik daftar.
    const sumber = readFileSync(
      path.resolve(__dirname, "../src/app/admin/produk/form-produk.tsx"),
      "utf8",
    );
    expect(sumber).toMatch(/router\.push\(`\/admin\/produk\/\$\{r\.id\}`\)/);
  });
});
