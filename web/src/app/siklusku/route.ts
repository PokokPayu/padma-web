import { NextResponse } from "next/server";
import type { AppRole } from "@/lib/auth/require-role";
import { COOKIE_LANJUT } from "@/lib/auth/tujuan-produk";
import { createServerSupabase } from "@/lib/supabase/server";
import { createPublikSupabase } from "@/lib/supabase/publik";
import { ambilHtmlSiklusku } from "@/lib/siklusku/isi-app";
import {
  PATH_SIKLUSKU,
  galatAuthAdalahGangguan,
  putuskanAksesSiklusku,
  tujuanTolakSiklusku,
} from "@/lib/siklusku/akses";

/**
 * Gerbang Siklusku (spec 2026-11-23, revisi 4): app hanya untuk klien yang
 * punya akses aktif yang DIBEKUKAN menyertakan Siklusku saat dibeli — dari
 * produk mana pun yang dicentang admin "Sertakan Siklusku" — plus admin dan
 * owner. Pertanyaannya satu: `punya_siklusku()`.
 *
 * HTML app tidak ada di repo (repo ini publik) maupun di `public/` (berkas
 * publik dilayani sebelum kode apa pun berjalan). Ia diunduh dari bucket
 * privat `produk-berkas` — lihat `@/lib/siklusku/isi-app` — dan hanya sesudah
 * gerbang lolos.
 *
 * Yang ditolak diarahkan ke halaman PRODUK, bukan ke `/masuk`: tautan ini
 * dibagikan di Instagram, dan sebagian besar pengunjungnya belum punya akun —
 * mereka perlu tahu apa yang dijual, bukan formulir login tanpa konteks.
 * Pengunjung yang belum login sekalian dititipi `padma_lanjut=/siklusku`, jadi
 * pembeli yang login dari halaman produk kembali ke app.
 *
 * GANGGUAN BUKAN PENOLAKAN. Bila Supabase tidak bisa ditanya (auth, profil,
 * `punya_siklusku`, atau storage), jawabannya 503 — tidak pernah redirect. SW
 * menghapus salinan offline saat menerima redirect (akses berakhir), jadi
 * memperlakukan gangguan sebagai penolakan akan menghapus app pembeli tepat
 * saat salinan offline itu dibutuhkan. 503 tetap gagal tertutup: tidak ada
 * yang lolos tanpa jawaban "ya" dari basis data.
 */
const TANPA_SIMPAN = { "Cache-Control": "private, no-store" };

function sedangGangguan(): Response {
  return new Response("Siklusku sedang tidak bisa dibuka. Coba lagi beberapa saat lagi.", {
    status: 503,
    headers: { ...TANPA_SIMPAN, "Content-Type": "text/plain; charset=utf-8", "Retry-After": "30" },
  });
}

export async function GET(request: Request) {
  const supabase = await createServerSupabase();

  // `auth.getUser()` langsung, BUKAN `penggunaSaatIni()`: helper itu
  // membuang `error`, dan di sini galatnya menentukan jawaban — "belum login"
  // (redirect) berbeda dari "server Auth tidak bisa ditanya" (503).
  const {
    data: { user },
    error: galatAuth,
  } = await supabase.auth.getUser();
  if (galatAuthAdalahGangguan(galatAuth)) return sedangGangguan();

  let peran: AppRole | null = null;
  if (user) {
    // `maybeSingle`: baris profil yang tidak ada berarti klien (sama dengan
    // `requireRole`), bukan gangguan.
    const { data: profil, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle<{ role: AppRole }>();
    if (error) return sedangGangguan();
    peran = profil?.role ?? "klien";
  }

  // `punya_siklusku` hanya di-grant ke `authenticated`, dan hanya bermakna
  // bagi klien — staf tidak punya baris `clients`.
  let punya = false;
  if (peran === "klien") {
    const { data, error } = await supabase.rpc("punya_siklusku");
    if (error) return sedangGangguan();
    punya = data === true;
  }

  if (putuskanAksesSiklusku({ peran, punya }) === "buka") {
    let html: string;
    try {
      html = await ambilHtmlSiklusku();
    } catch {
      return sedangGangguan();
    }
    return new Response(html, { headers: { ...TANPA_SIMPAN, "Content-Type": "text/html; charset=utf-8" } });
  }

  // Klien publik (anon, tanpa cookie): yang kita mau justru pandangan
  // pengunjung umum — policy "produk: baca publik yang aktif" hanya membuka
  // produk tayang, persis syarat halaman `/produk/<slug>` ada. Galat di sini
  // hanya memengaruhi ARAH redirect (katalog), bukan keputusan menolak — yang
  // sudah pasti dari jawaban basis data di atas.
  const { data: tayang } = await createPublikSupabase()
    .from("digital_products")
    .select("slug")
    .eq("aktif", true)
    .eq("sertakan_siklusku", true)
    .order("urutan");
  const slugTayang = (tayang ?? []).map((p: { slug: string }) => p.slug);

  // Revisi 5: klien yang PERNAH mendapat Siklusku dan aksesnya kini habis
  // diarahkan ke produk tayang miliknya — tempat ia bisa memperpanjang — bukan
  // ke katalog. Akses yang DICABUT tidak diikutkan: ia tidak bisa diperpanjang.
  // Akses dibaca lewat SESI klien (RLS "klien baca miliknya"); galat di sini
  // hanya mengubah arah, bukan keputusan menolak.
  let slugMilik: string | null = null;
  if (peran === "klien") {
    const { data: milik } = await supabase
      .from("digital_entitlements")
      .select("product_id")
      .eq("dengan_siklusku", true)
      .is("dicabut_pada", null)
      .order("diberikan_pada", { ascending: false });
    const idMilik = (milik ?? []).map((m: { product_id: string }) => m.product_id);
    if (idMilik.length > 0) {
      const { data: tayangMilik } = await createPublikSupabase()
        .from("digital_products")
        .select("id, slug")
        .eq("aktif", true)
        .in("id", idMilik);
      const slugPerId = new Map((tayangMilik ?? []).map((p: { id: string; slug: string }) => [p.id, p.slug]));
      slugMilik = idMilik.map((id) => slugPerId.get(id)).find((s) => s !== undefined) ?? null;
    }
  }

  const res = NextResponse.redirect(new URL(tujuanTolakSiklusku(slugTayang, slugMilik), request.url));
  if (!user) {
    res.cookies.set(COOKIE_LANJUT, PATH_SIKLUSKU, { path: "/", maxAge: 3600, sameSite: "lax" });
  }
  return res;
}
