/**
 * Sumber HTML app Siklusku (spec 2026-11-23, revisi 3).
 *
 * HTML app BERBAYAR dan repo ini PUBLIK, jadi berkasnya tidak pernah ada di
 * git. Ia hidup di bucket privat `produk-berkas` — bucket yang sama dengan PDF
 * produk berbayar, tanpa satu pun policy, sehingga hanya service role yang
 * bisa membacanya. Pengunggahnya `scripts/siklusku-unggah.ts`, yang menolak
 * berkas yang gagal `periksaHtmlSiklusku`.
 *
 * Modul ini hanya dipanggil route handler `/siklusku`, SESUDAH gerbang lolos.
 */
import { createAdminSupabase } from "@/lib/supabase/admin";

export const BUCKET_SIKLUSKU = "produk-berkas";
export const OBJEK_SIKLUSKU = "siklusku/siklusku.html";

/**
 * Memo per instans dengan umur. Tanpa umur, unggahan baru baru sampai ke
 * pembeli saat instans didaur ulang; tanpa memo, setiap pembukaan app
 * mengunduh ~100 KB dari storage.
 *
 * Galat TIDAK di-memo — satu unduhan yang gagal tidak boleh menggagalkan
 * setiap permintaan sesudahnya di instans yang sama. Bila penyegaran gagal
 * sementara isi lama masih ada, isi lama dipakai: app yang sedikit basi lebih
 * baik daripada pembeli yang ditolak karena gangguan storage.
 */
export function buatPemuatHtml(
  unduh: () => Promise<string>,
  { umurMs = 5 * 60_000, sekarang = Date.now }: { umurMs?: number; sekarang?: () => number } = {},
): () => Promise<string> {
  let isi: string | null = null;
  let diambilPada = 0;
  return async () => {
    if (isi !== null && sekarang() - diambilPada <= umurMs) return isi;
    try {
      isi = await unduh();
      diambilPada = sekarang();
      return isi;
    } catch (galat) {
      if (isi !== null) return isi;
      throw galat;
    }
  };
}

async function unduhDariBucket(): Promise<string> {
  const { data, error } = await createAdminSupabase().storage.from(BUCKET_SIKLUSKU).download(OBJEK_SIKLUSKU);
  if (error || !data) throw new Error(`HTML Siklusku tidak terbaca dari ${BUCKET_SIKLUSKU}/${OBJEK_SIKLUSKU}: ${error?.message ?? "kosong"}`);
  return data.text();
}

export const ambilHtmlSiklusku = buatPemuatHtml(unduhDariBucket);
