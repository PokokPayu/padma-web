/**
 * Siapa boleh membuka `/siklusku` (spec 2026-11-23, revisi 4) — fungsi murni,
 * tanpa I/O, supaya keputusannya diuji tanpa basis data. Route handler
 * `src/app/siklusku/route.ts` yang mengumpulkan masukannya.
 *
 * Berkas ini SENGAJA tidak mengimpor `@/lib/auth/tujuan-produk`: modul itu
 * mengimpor `PATH_SIKLUSKU` dari sini, dan impor balik akan membuat siklus.
 */
import type { AppRole } from "@/lib/auth/require-role";

export const PATH_SIKLUSKU = "/siklusku";

/**
 * Admin dan owner selalu boleh (memeriksa isi tanpa membeli). Klien hanya bila
 * `punya_siklusku()` — akses aktif, belum dicabut, belum kedaluwarsa, dan
 * DIBEKUKAN menyertakan Siklusku saat dibeli (revisi 4). `peran === null`
 * berarti belum login.
 */
export function putuskanAksesSiklusku(a: { peran: AppRole | null; punya: boolean }): "buka" | "tolak" {
  if (a.peran === "admin" || a.peran === "owner") return "buka";
  return a.peran === "klien" && a.punya ? "buka" : "tolak";
}

/**
 * Apakah galat `auth.getUser()` berarti Supabase sedang GANGGUAN, bukan
 * "pengunjung ini belum login"? auth-js tidak melempar saat jaringan putus —
 * ia memulangkan `{ user: null, error }` — jadi tanpa pembedaan ini pembeli
 * yang membuka app saat gangguan ditolak, dan SW menghapus salinan offline-nya.
 *
 * Belum login: tidak ada sesi (`AuthSessionMissingError`), atau server Auth
 * MENOLAK token dengan 4xx. Gangguan: galat jaringan
 * (`AuthRetryableFetchError`, apa pun statusnya), 5xx, atau jawaban tanpa
 * status (bukan JSON). Struktural, tanpa mengimpor auth-js, supaya tetap murni.
 */
export function galatAuthAdalahGangguan(galat: { name?: string; status?: number } | null): boolean {
  if (!galat) return false;
  if (galat.name === "AuthRetryableFetchError") return true;
  const status = galat.status ?? 0;
  return !(status >= 400 && status < 500);
}

/**
 * Ke mana pengunjung yang ditolak diarahkan, dari slug produk TAYANG yang
 * menyertakan Siklusku. Tepat satu → halamannya; nol atau lebih dari satu →
 * katalog, supaya tidak memilih salah satu produk secara sewenang-wenang (dan
 * `/produk/<slug>` produk nonaktif berakhir di 404).
 *
 * Revisi 5: `slugMilik` — produk tayang yang PERNAH memberi pembeli ini
 * Siklusku (aksesnya kini habis) — mendahului aturan umum, supaya ia diarahkan
 * ke produk yang bisa ia perpanjang, bukan ke katalog.
 */
/**
 * Produk milik pembeli tempat ia bisa MEMPERPANJANG Siklusku (revisi 5).
 * `idUrut`: produk dari akses bersiklusku miliknya yang tidak dicabut, terbaru
 * dulu. `produkTayang`: produk tayang di antaranya. Yang dipilih harus masih
 * DICENTANG: membeli ulang produk yang centangnya dicabut membekukan `false`,
 * jadi mengarahkan ke sana berarti menyuruh pembeli membayar tanpa mendapat
 * Siklusku (temuan tinjauan akhir revisi 5).
 */
export function pilihSlugMilik(
  idUrut: string[],
  produkTayang: Array<{ id: string; slug: string; sertakan_siklusku: boolean }>,
): string | null {
  const layak = new Map(produkTayang.filter((p) => p.sertakan_siklusku).map((p) => [p.id, p.slug]));
  for (const id of idUrut) {
    const slug = layak.get(id);
    if (slug !== undefined) return slug;
  }
  return null;
}

export function tujuanTolakSiklusku(slugTayang: string[], slugMilik: string | null = null): string {
  if (slugMilik) return `/produk/${slugMilik}`;
  return slugTayang.length === 1 ? `/produk/${slugTayang[0]}` : "/produk";
}
