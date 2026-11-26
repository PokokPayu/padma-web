import Link from "next/link";
import { produkSaya } from "@/lib/passport/produk-saya";
import { ambilKlien } from "@/lib/passport/data";
import { periksaPesananMenggantung } from "@/lib/pesanan/periksa-menggantung";
import { ringkasJumlahMateri, statusAkses, formatTanggalAkses } from "@/lib/produk/status";
import { urlSampulPublik } from "@/lib/produk/objek";
import { hitungKeranjang } from "@/lib/keranjang/baca";
import { createServerSupabase } from "@/lib/supabase/server";
import { PATH_SIKLUSKU } from "@/lib/siklusku/akses";

// Judul mengandalkan template `%s · PADMA` di root layout.
export const metadata = { title: "Pembelian Saya" };

// Tidak ada `requireRole` di sini — layout.tsx sudah menjaga `/passport/**`
// dengan `requireRole(["klien"])` (satu-satunya sumber matriks peran yang
// diuji `tests/access-matrix-layouts.test.ts`); pola yang sama dipakai
// SELURUH halaman passport lain (mis. `passport/materi/page.tsx`).
export default async function HalamanProdukSaya() {
  const klien = await ambilKlien();
  if (!klien) return null; // layout sudah menangani; ini penjaga tipe

  // LAPIS 1b (spec "Rekonsiliasi"). Urutannya MENGIKAT: pemeriksaan lebih dulu,
  // baru pembacaan. Dibalik, akses yang baru saja terbit dalam permintaan yang
  // sama tidak ikut terbaca — dan yang dilihat pembeli adalah halaman kosong
  // tepat sesudah pembayarannya berhasil, yaitu kebohongan yang paling mahal.
  //
  // Halaman ini memang sudah dynamic (ada sesi, `ambilKlien()` membaca cookie),
  // jadi tidak ada ongkos cache yang hilang — berbeda dengan `/produk/[slug]`
  // yang karena itu dipicu dari peramban.
  await periksaPesananMenggantung();

  const supabase = await createServerSupabase();
  const [produk, isiKeranjang, { data: punyaSiklusku }] = await Promise.all([
    produkSaya(klien.id),
    hitungKeranjang(),
    // Spec revisi 5: pembeli tidak boleh harus MENEBAK bahwa Siklusku ada di
    // dalam halaman detail salah satu produknya. Pertanyaan yang sama dengan
    // gerbang `/siklusku`, jadi kartu ini tampil tepat bagi yang akan lolos.
    supabase.rpc("punya_siklusku"),
  ]);

  return (
    <section className="rounded-2xl border border-black/10 bg-white p-6">
      <h1 className="mb-4 font-serif text-xl text-night">
        Pembelian Saya{" "}
        <span className="font-sans text-xs font-semibold text-ink-soft">
          produk digital yang Anda miliki
        </span>
      </h1>
      {punyaSiklusku === true && (
        <div className="mb-4 rounded-xl border border-black/10 bg-paper p-4 text-[13.5px] text-[#3C4C42]">
          <h2 className="font-serif text-lg text-ink">Siklusku</h2>
          <p className="mt-1 mb-3">
            Roda siklus, catatan haid, dan tanda bahaya. Pasang di layar utama HP supaya catatan tidak hilang.
          </p>
          {/* `<a>`, bukan `Link`: /siklusku adalah route handler yang memulangkan dokumen utuh. */}
          <a
            href={PATH_SIKLUSKU}
            className="inline-block rounded-xl bg-pine px-4 py-2 text-[13px] font-bold text-[#F5EEDC]"
          >
            Buka Siklusku
          </a>
        </div>
      )}
      {isiKeranjang > 0 && (
        <Link
          href="/passport/keranjang"
          className="mb-4 inline-flex min-h-[44px] items-center rounded-lg border border-night/20 px-4 text-[13.5px] font-bold text-night"
        >
          Keranjang ({isiKeranjang})
        </Link>
      )}

      {produk.length === 0 ? (
        <p className="rounded-xl border border-dashed border-black/10 bg-paper p-4 text-[13px] text-ink-soft">
          Belum ada produk digital yang Anda ambil. Jelajahi{" "}
          <Link href="/produk" className="font-semibold text-leaf underline">
            etalase produk
          </Link>{" "}
          untuk mulai.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {produk.map((p) => {
            const s = statusAkses(p.berlakuSampai);
            const habis = s.keadaan === "habis";
            const sampul = urlSampulPublik(p.sampulObjek);
            return (
              <Link
                key={p.id}
                // Beli lagi hanya bermakna bila produknya masih dijual: `/produk/<slug>`
                // untuk produk nonaktif adalah 404. Yang sudah ditarik tetap
                // bisa dibuka daftar isinya (pratinjau tak berlaku, lihat
                // `DaftarMateri`).
                href={habis && p.aktif ? `/produk/${p.slug}` : `/passport/produk/${p.slug}`}
                data-produk-id={p.id}
                className="flex items-start gap-3.5 rounded-xl border border-black/10 bg-[#FFFEFA] p-4 transition hover:-translate-y-0.5 hover:border-gold"
              >
                <span className="flex h-14 w-14 flex-none items-center justify-center overflow-hidden rounded-xl bg-leaf-soft text-[17px] text-leaf">
                  {sampul ? <img src={sampul} alt="" className="h-full w-full object-cover" /> : "▶"}
                </span>
                <span className="min-w-0">
                  <b className="block text-[13.5px] leading-tight">{p.judul}</b>
                  <span className="block text-[11.5px] text-ink-soft">{ringkasJumlahMateri(p.jenisMateri)}</span>
                  <span className={`mt-0.5 block text-[11.5px] font-semibold ${habis ? "text-clay" : "text-leaf"}`}>
                    {s.keadaan === "selamanya" && "Akses selamanya"}
                    {s.keadaan === "aktif" && `Aktif sampai ${formatTanggalAkses(s.sampai)}`}
                    {habis && (p.aktif ? "Masa berlaku habis · Beli lagi" : "Masa berlaku habis · Produk tidak dijual lagi")}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
