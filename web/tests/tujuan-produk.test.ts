import { describe, it, expect } from "vitest";
import { tujuanProdukAman } from "@/lib/auth/tujuan-produk";

describe("tujuanProdukAman — hanya path produk di situs ini", () => {
  it("menerima path produk berslug sah", () => {
    expect(tujuanProdukAman("/produk/panduan-nifas")).toBe("/produk/panduan-nifas");
    expect(tujuanProdukAman("/produk/e-book-2")).toBe("/produk/e-book-2");
  });

  it("menerima /siklusku (spec 2026-11-23: kembali ke app sesudah login)", () => {
    expect(tujuanProdukAman("/siklusku")).toBe("/siklusku");
  });

  it.each([
    null,
    undefined,
    "",
    "//situs-lain.com",
    "https://situs-lain.com/produk/x",
    "/produk/",
    "/produk/../admin",
    "/produk/x/y",
    "/produk/x?y=1",
    "/produk/Huruf-Besar",
    "/produk/-x",
    "/admin",
    "/siklusku/",
    "/siklusku/x",
    "/sikluskux",
    "/siklusku?x=1",
    `/produk/${"a".repeat(200)}`,
  ])("menolak %s", (nilai) => {
    expect(tujuanProdukAman(nilai)).toBeNull();
  });
});
