/**
 * Siapa boleh membuka `/siklusku` (spec 2026-11-23, revisi 2) — fungsi murni,
 * tanpa I/O, supaya keputusannya diuji tanpa basis data. Route handler
 * `src/app/siklusku/route.ts` yang mengumpulkan masukannya.
 *
 * Berkas ini SENGAJA tidak mengimpor `@/lib/auth/tujuan-produk`: modul itu
 * mengimpor `PATH_SIKLUSKU` dari sini, dan impor balik akan membuat siklus.
 */
import type { AppRole } from "@/lib/auth/require-role";

export const PATH_SIKLUSKU = "/siklusku";

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * UUID produk yang membuka Siklusku, dari env server `SIKLUSKU_PRODUK_ID`.
 * ID, bukan slug: slug bisa diubah admin dari panel, ID tidak.
 *
 * Nilai kosong atau salah bentuk → `null`, dan `null` menutup gerbang bagi
 * SEMUA klien. Gerbang yang gagal terbuka karena salah ketik di dashboard
 * Vercel tidak akan pernah ketahuan dari akun admin, yang selalu lolos.
 */
export function idProdukSiklusku(nilai: string | undefined = process.env.SIKLUSKU_PRODUK_ID): string | null {
  const bersih = nilai?.trim().toLowerCase() ?? "";
  return POLA_UUID.test(bersih) ? bersih : null;
}

/**
 * Admin dan owner selalu boleh (memeriksa isi tanpa membeli). Klien hanya bila
 * produk Siklusku terkonfigurasi DAN `punya_produk` — akses aktif, belum
 * dicabut, belum kedaluwarsa. `peran === null` berarti belum login.
 */
export function putuskanAksesSiklusku(a: {
  peran: AppRole | null;
  idProduk: string | null;
  punya: boolean;
}): "buka" | "tolak" {
  if (a.peran === "admin" || a.peran === "owner") return "buka";
  return a.peran === "klien" && a.idProduk !== null && a.punya ? "buka" : "tolak";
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
 * Ke mana pengunjung yang ditolak diarahkan. `/produk/<slug>` hanya ada untuk
 * produk yang masih tayang; produk yang dinonaktifkan admin akan berakhir di
 * 404, jadi arahnya katalog.
 */
export function tujuanTolakSiklusku(produk: { slug: string; aktif: boolean } | null): string {
  return produk?.aktif ? `/produk/${produk.slug}` : "/produk";
}
