import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { penggunaSaatIni, profilSaatIni } from "@/lib/auth/sesi";
import type { AppRole } from "@/lib/auth/require-role";
import { COOKIE_LANJUT } from "@/lib/auth/tujuan-produk";
import { createServerSupabase } from "@/lib/supabase/server";
import { createPublikSupabase } from "@/lib/supabase/publik";
import {
  PATH_SIKLUSKU,
  idProdukSiklusku,
  putuskanAksesSiklusku,
  tujuanTolakSiklusku,
} from "@/lib/siklusku/akses";

// `fs` untuk membaca berkas app — butuh Node, bukan Edge.
export const runtime = "nodejs";

/**
 * Gerbang Siklusku (spec 2026-11-23, revisi 2): app hanya untuk klien yang
 * punya akses aktif ke produk `SIKLUSKU_PRODUK_ID`, plus admin dan owner.
 *
 * HTML app sengaja TIDAK di `public/`: berkas publik dilayani sebelum kode apa
 * pun berjalan, jadi `/siklusku/index.html` akan terbuka bagi siapa saja dan
 * gerbang ini tinggal hiasan. Ia dibaca dari samping rute ini, dan
 * `outputFileTracingIncludes` di next.config.ts memastikannya ikut ter-deploy.
 *
 * Yang ditolak diarahkan ke halaman PRODUK, bukan ke `/masuk`: tautan ini
 * dibagikan di Instagram, dan sebagian besar pengunjungnya belum punya akun —
 * mereka perlu tahu apa yang dijual, bukan formulir login tanpa konteks.
 * Pengunjung yang belum login sekalian dititipi `padma_lanjut=/siklusku`, jadi
 * pembeli yang login dari halaman produk kembali ke app.
 *
 * Gagal tertutup: env kosong atau salah bentuk menolak setiap klien.
 */
let isiApp: Promise<string> | null = null;
const bacaApp = () =>
  (isiApp ??= readFile(path.join(process.cwd(), "src/app/siklusku/siklusku.html"), "utf8"));

export async function GET(request: Request) {
  const user = await penggunaSaatIni();
  const peran = user ? (((await profilSaatIni())?.role ?? "klien") as AppRole) : null;
  const idProduk = idProdukSiklusku();

  // `punya_produk` hanya di-grant ke `authenticated`, dan hanya bermakna
  // bagi klien — staf tidak punya baris `clients`.
  let punya = false;
  if (peran === "klien" && idProduk) {
    const supabase = await createServerSupabase();
    const { data } = await supabase.rpc("punya_produk", { p_product_id: idProduk });
    punya = data === true;
  }

  if (putuskanAksesSiklusku({ peran, idProduk, punya }) === "buka") {
    return new Response(await bacaApp(), {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  }

  // Klien publik (anon, tanpa cookie): yang kita mau justru pandangan
  // pengunjung umum — policy "produk: baca publik yang aktif" hanya membuka
  // produk tayang, persis syarat halaman `/produk/<slug>` ada.
  const produk = idProduk
    ? (
        await createPublikSupabase()
          .from("digital_products")
          .select("slug, aktif")
          .eq("id", idProduk)
          .maybeSingle<{ slug: string; aktif: boolean }>()
      ).data
    : null;

  const res = NextResponse.redirect(new URL(tujuanTolakSiklusku(produk), request.url));
  if (!user) {
    res.cookies.set(COOKIE_LANJUT, PATH_SIKLUSKU, { path: "/", maxAge: 3600, sameSite: "lax" });
  }
  return res;
}
