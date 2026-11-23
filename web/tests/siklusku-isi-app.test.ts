/**
 * Pemuat HTML Siklusku dari bucket privat (spec 2026-11-23, revisi 3).
 *
 * Dua kegagalan yang tidak terlihat saat diklik sekali: galat unduh yang
 * di-memo membuat SETIAP permintaan di instans itu gagal sampai cold start,
 * dan memo tanpa umur membuat unggahan baru tidak pernah sampai ke pembeli
 * sebelum instans didaur ulang.
 */
import { describe, it, expect, vi } from "vitest";
import { buatPemuatHtml } from "@/lib/siklusku/isi-app";

describe("buatPemuatHtml", () => {
  it("dalam umurnya, isi diunduh sekali saja", async () => {
    const unduh = vi.fn().mockResolvedValue("<html>v1</html>");
    const ambil = buatPemuatHtml(unduh, { umurMs: 1000, sekarang: () => 0 });
    expect(await ambil()).toBe("<html>v1</html>");
    expect(await ambil()).toBe("<html>v1</html>");
    expect(unduh).toHaveBeenCalledTimes(1);
  });

  it("sesudah umurnya lewat, isi diunduh ulang", async () => {
    let t = 0;
    const unduh = vi.fn().mockResolvedValueOnce("v1").mockResolvedValueOnce("v2");
    const ambil = buatPemuatHtml(unduh, { umurMs: 1000, sekarang: () => t });
    expect(await ambil()).toBe("v1");
    t = 1001;
    expect(await ambil()).toBe("v2");
  });

  it("galat tidak di-memo: panggilan berikutnya mencoba lagi", async () => {
    const unduh = vi.fn().mockRejectedValueOnce(new Error("putus")).mockResolvedValueOnce("v1");
    const ambil = buatPemuatHtml(unduh, { umurMs: 1000, sekarang: () => 0 });
    await expect(ambil()).rejects.toThrow("putus");
    expect(await ambil()).toBe("v1");
  });

  it("penyegaran gagal tetapi ada isi lama → isi lama dipakai", async () => {
    let t = 0;
    const unduh = vi.fn().mockResolvedValueOnce("v1").mockRejectedValueOnce(new Error("putus"));
    const ambil = buatPemuatHtml(unduh, { umurMs: 1000, sekarang: () => t });
    expect(await ambil()).toBe("v1");
    t = 5000;
    expect(await ambil()).toBe("v1");
  });
});
