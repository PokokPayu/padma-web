/**
 * Keputusan gerbang `/siklusku` (spec 2026-11-23, revisi 2) — fungsi murni.
 *
 * Yang dikunci di sini buta bagi klik manual: pemilik repo menguji sebagai
 * admin, dan admin SELALU lolos. Env yang kosong atau salah ketik di Vercel
 * tidak akan pernah terlihat dari akun admin — tetapi harus menutup pintu bagi
 * setiap klien, bukan membukanya.
 */
import { describe, it, expect, vi } from "vitest";
import {
  galatAuthAdalahGangguan,
  idProdukSiklusku,
  putuskanAksesSiklusku,
  tujuanTolakSiklusku,
} from "@/lib/siklusku/akses";

const ID = "3f2b8c1e-9a4d-4e7f-b6a2-0c5d8e1f2a3b";

describe("idProdukSiklusku", () => {
  it("menerima UUID, memangkas spasi, dan mengecilkan huruf", () => {
    expect(idProdukSiklusku(ID)).toBe(ID);
    expect(idProdukSiklusku(` ${ID.toUpperCase()} `)).toBe(ID);
  });
  it.each(["", "abc", `${ID}x`, "paket-siklusku"])("menolak %s", (v) =>
    expect(idProdukSiklusku(v)).toBeNull());
  it("tanpa argumen membaca env SIKLUSKU_PRODUK_ID", () => {
    vi.stubEnv("SIKLUSKU_PRODUK_ID", ID);
    expect(idProdukSiklusku()).toBe(ID);
    vi.stubEnv("SIKLUSKU_PRODUK_ID", "");
    expect(idProdukSiklusku()).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("putuskanAksesSiklusku", () => {
  it.each([
    [{ peran: null, idProduk: ID, punya: false }, "tolak"],
    [{ peran: "klien", idProduk: ID, punya: true }, "buka"],
    [{ peran: "klien", idProduk: ID, punya: false }, "tolak"],
    [{ peran: "klien", idProduk: null, punya: true }, "tolak"], // env kosong → gagal tertutup
    [{ peran: "admin", idProduk: null, punya: false }, "buka"],
    [{ peran: "owner", idProduk: null, punya: false }, "buka"],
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
  it("produk aktif → halaman produknya; nonaktif atau tidak ada → katalog", () => {
    expect(tujuanTolakSiklusku({ slug: "paket-siklusku", aktif: true })).toBe("/produk/paket-siklusku");
    expect(tujuanTolakSiklusku({ slug: "paket-siklusku", aktif: false })).toBe("/produk");
    expect(tujuanTolakSiklusku(null)).toBe("/produk");
  });
});
