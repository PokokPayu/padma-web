/**
 * Keputusan gerbang `/siklusku` (spec 2026-11-23, revisi 4) — fungsi murni.
 *
 * Yang dikunci di sini buta bagi klik manual: pemilik repo menguji sebagai
 * admin, dan admin SELALU lolos. Klien hanya lolos bila basis data menjawab
 * "ya" lewat `punya_siklusku()` — tidak ada env atau setelan produk yang bisa
 * membuka pintu bagi klien tanpa akses.
 */
import { describe, it, expect } from "vitest";
import {
  galatAuthAdalahGangguan,
  pilihSlugMilik,
  putuskanAksesSiklusku,
  tujuanTolakSiklusku,
} from "@/lib/siklusku/akses";

describe("putuskanAksesSiklusku", () => {
  it.each([
    [{ peran: null, punya: false }, "tolak"],
    [{ peran: "klien", punya: true }, "buka"],
    [{ peran: "klien", punya: false }, "tolak"],
    [{ peran: "admin", punya: false }, "buka"],
    [{ peran: "owner", punya: false }, "buka"],
  ] as const)("%j → %s", (a, hasil) => expect(putuskanAksesSiklusku(a)).toBe(hasil));
});

/**
 * Temuan tinjauan akhir: auth-js tidak melempar saat jaringan putus — ia
 * memulangkan `{ user: null, error }`. Tanpa pembedaan ini, pembeli yang
 * membuka app saat Supabase gangguan dianggap "belum login", dialihkan ke
 * katalog, dan SW menghapus salinan offline-nya.
 */
describe("galatAuthAdalahGangguan", () => {
  it.each([
    [null, false],
    [{ name: "AuthSessionMissingError", status: 400 }, false], // tidak ada sesi = belum login
    [{ name: "AuthApiError", status: 401 }, false],             // JWT ditolak = belum login
    [{ name: "AuthApiError", status: 403 }, false],
    [{ name: "AuthRetryableFetchError", status: 0 }, true],     // jaringan putus
    [{ name: "AuthRetryableFetchError", status: 503 }, true],
    [{ name: "AuthApiError", status: 500 }, true],
    [{ name: "AuthUnknownError" }, true],                         // jawaban bukan JSON
  ] as const)("%j → %s", (galat, hasil) => expect(galatAuthAdalahGangguan(galat)).toBe(hasil));
});

describe("tujuanTolakSiklusku", () => {
  it("tepat satu produk tayang bercentang → halaman produknya", () => {
    expect(tujuanTolakSiklusku(["paket-siklusku"])).toBe("/produk/paket-siklusku");
  });
  it.each([[[]], [["a", "b"]]])("%j → katalog, tidak memilih secara acak", (slug) => {
    expect(tujuanTolakSiklusku(slug)).toBe("/produk");
  });
  it("pembeli yang aksesnya habis → produk tayang MILIKNYA, mendahului aturan umum (revisi 5)", () => {
    expect(tujuanTolakSiklusku(["a", "b"], "milik")).toBe("/produk/milik");
    expect(tujuanTolakSiklusku([], "milik")).toBe("/produk/milik");
    expect(tujuanTolakSiklusku(["a"], null)).toBe("/produk/a");
  });
});

/**
 * Temuan tinjauan akhir revisi 5: arah "perpanjang di sini" hanya jujur bila
 * membeli ulang produk itu SEKARANG memang memberi Siklusku — yaitu produk yang
 * masih tayang DAN masih dicentang. Produk yang centangnya dicabut membekukan
 * `false` saat dibeli ulang: pembeli membayar dan tetap tidak mendapat Siklusku.
 */
describe("pilihSlugMilik", () => {
  const P = (id: string, sertakan_siklusku: boolean) => ({ id, slug: `slug-${id}`, sertakan_siklusku });

  it("produk terbaru yang centangnya dicabut dilewati → produk lebih lama yang masih dicentang", () => {
    expect(pilihSlugMilik(["baru", "lama"], [P("baru", false), P("lama", true)])).toBe("slug-lama");
  });
  it("produk terbaru yang tidak tayang (tak ada di daftar) dilewati", () => {
    expect(pilihSlugMilik(["nonaktif", "lama"], [P("lama", true)])).toBe("slug-lama");
  });
  it("urutan akses (terbaru dulu) yang menentukan, bukan urutan daftar produk", () => {
    expect(pilihSlugMilik(["b", "a"], [P("a", true), P("b", true)])).toBe("slug-b");
  });
  it("tak ada yang memenuhi → null (jatuh ke aturan umum)", () => {
    expect(pilihSlugMilik(["x"], [P("x", false)])).toBeNull();
    expect(pilihSlugMilik([], [])).toBeNull();
  });
});
