/**
 * Centang "Sertakan Siklusku" lewat action admin yang ASLI (spec 2026-11-23
 * rev. 4), dengan sesi admin sungguhan — RLS dan requireRole berjalan apa
 * adanya (pola tests/admin-mitra.test.ts).
 *
 * Temuan tinjauan akhir: lencana "Termasuk Siklusku" dirender ke halaman
 * `/produk/<slug>` yang di-cache 300 detik, dan `revalidatePath("/produk")`
 * TIDAK menyegarkan halaman ber-slug. Sesudah centang dicabut, lencana tetap
 * tampil — pembeli membayar mengira Siklusku termasuk, padahal yang dibekukan
 * saat checkout `false`. Tidak terlihat saat diklik: admin melihat panel, bukan
 * halaman publik yang di-cache.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { signInAs } from "./helpers/as-user";

const svc = createAdminSupabase();

const ref = vi.hoisted(() => ({ sesi: null as SupabaseClient | null }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ref.sesi!,
}));

const jejak = vi.hoisted(() => ({ revalidate: [] as Array<[string, string | undefined]> }));
vi.mock("next/cache", () => ({
  revalidatePath: (p: string, jenis?: string) => {
    jejak.revalidate.push([p, jenis]);
  },
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const { perbaruiProduk, berikanSiklusku } = await import("@/app/admin/produk/aksi");
const ANANDA_CLIENT_ID = "44444444-4444-4444-4444-444444444401";

const produkUji: string[] = [];

async function semaiProduk(siklusku: boolean) {
  const slug = `pad-uji-centang-${Date.now()}-${produkUji.length}`;
  const { data, error } = await svc.from("digital_products")
    .insert({ judul: "PAD-UJI Centang", slug, aktif: true, sertakan_siklusku: siklusku })
    .select("id").single();
  if (error) throw error;
  produkUji.push(data!.id);
  return { id: data!.id as string, slug };
}

function formulir(isi: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(isi)) fd.set(k, v);
  return fd;
}

const sertakan = async (id: string) =>
  (await svc.from("digital_products").select("sertakan_siklusku").eq("id", id).single()).data!.sertakan_siklusku;

beforeAll(async () => {
  ref.sesi = await signInAs("admin@padma.test");
});

afterEach(async () => {
  jejak.revalidate = [];
  while (produkUji.length) await svc.from("digital_products").delete().eq("id", produkUji.pop()!);
});

describe("perbaruiProduk — centang Sertakan Siklusku", () => {
  it("mencentang menyimpan true", async () => {
    const p = await semaiProduk(false);
    const r = await perbaruiProduk(p.id, formulir({ judul: "PAD-UJI Centang", slug: p.slug, urutan: "0", sertakan_siklusku: "1" }));
    expect(r).toEqual({ ok: true });
    expect(await sertakan(p.id)).toBe(true);
  });

  it("menyimpan form tanpa centang menyimpan false (FormProduk selalu merender kotaknya)", async () => {
    const p = await semaiProduk(true);
    const r = await perbaruiProduk(p.id, formulir({ judul: "PAD-UJI Centang", slug: p.slug, urutan: "0" }));
    expect(r).toEqual({ ok: true });
    expect(await sertakan(p.id)).toBe(false);
  });

  it("berikanSiklusku: pembeli aktif tanpa Siklusku diberi, jumlahnya dipulangkan (revisi 5)", async () => {
    const p = await semaiProduk(false);
    await svc.from("digital_entitlements").insert({ client_id: ANANDA_CLIENT_ID, product_id: p.id, sumber: "gratis" });
    await svc.from("digital_products").update({ sertakan_siklusku: true }).eq("id", p.id);
    const r = await berikanSiklusku(p.id);
    expect(r).toEqual({ ok: true, jumlah: 1 });
    const { data } = await svc.from("digital_entitlements").select("dengan_siklusku")
      .eq("client_id", ANANDA_CLIENT_ID).eq("product_id", p.id).single();
    expect(data!.dengan_siklusku).toBe(true);
  });

  it("berikanSiklusku: produk tanpa centang ditolak dengan pesan basis data", async () => {
    const p = await semaiProduk(false);
    const r = await berikanSiklusku(p.id);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.pesan).toContain("tidak menyertakan Siklusku");
  });

  it("menyegarkan halaman produk publik ber-slug yang di-cache, tempat lencana dirender", async () => {
    const p = await semaiProduk(true);
    await perbaruiProduk(p.id, formulir({ judul: "PAD-UJI Centang", slug: p.slug, urutan: "0" }));
    expect(jejak.revalidate).toContainEqual(["/produk/[slug]", "page"]);
  });
});
