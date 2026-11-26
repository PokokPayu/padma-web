/**
 * Addon Siklusku per produk (spec 2026-11-23, revisi 4) — basis data.
 *
 * Status Siklusku DIBEKUKAN saat beli, seperti harga dan masa berlaku: mencabut
 * centang produk tidak mencabut apa yang sudah dibayar pembeli. Pembekuan
 * dikerjakan dua trigger (order_items, digital_entitlements), bukan dengan
 * mendefinisikan ulang fungsi checkout/penerbitan — jadi setiap jalur penerbitan
 * yang ada diuji di sini lewat fungsi aslinya.
 *
 * Kegagalan di sini tidak terlihat dari panel: admin selalu lolos gerbang, dan
 * galat RLS pulang sebagai `null`. Karena itu `punya_siklusku` dan pembacaan
 * kolom diuji lewat SESI KLIEN, bukan service role.
 */
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { anonClient, signInAs } from "./helpers/as-user";

const svc = createAdminSupabase();
const KLIEN = "ananda@padma.test";
const ANANDA_CLIENT_ID = "44444444-4444-4444-4444-444444444401";
const produkUji: string[] = [];
let nomor = 0;

async function semaiProduk(o: { harga: number; bulan?: number | null; siklusku: boolean }): Promise<string> {
  nomor += 1;
  const { data, error } = await svc.from("digital_products")
    .insert({
      judul: `PAD-UJI Siklusku ${nomor}`,
      slug: `pad-uji-siklusku-${nomor}-${Date.now()}`,
      aktif: true,
      masa_berlaku_bulan: o.bulan ?? null,
      sertakan_siklusku: o.siklusku,
    })
    .select("id").single();
  if (error) throw error;
  produkUji.push(data!.id);
  await svc.from("digital_product_prices").insert({ product_id: data!.id, harga: o.harga, berlaku_sejak: "2026-09-01" });
  return data!.id;
}

const setelCentang = async (produkId: string, nilai: boolean) => {
  const { error } = await svc.from("digital_products").update({ sertakan_siklusku: nilai }).eq("id", produkId);
  if (error) throw error;
};

/** `dengan_siklusku_beku` SENGAJA tidak dikirim kecuali `paksa` diisi — trigger yang menurunkannya. */
async function semaiPesananLunas(produkId: string, paksa?: boolean) {
  nomor += 1;
  const { data: o, error } = await svc.from("orders").insert({
    kode: `PSN-261123-${nomor.toString().padStart(6, "0")}`,
    client_id: ANANDA_CLIENT_ID,
    jumlah_item: 1,
    status: "lunas",
    lunas_pada: new Date().toISOString(),
    ditutup_pada: new Date().toISOString(),
  }).select("id").single();
  if (error) throw error;
  const item: Record<string, unknown> = {
    pesanan_id: o!.id, jenis: "produk_digital", product_id: produkId,
    judul_beku: "Uji", harga_beku: 10_000, urutan: 1, masa_berlaku_bulan_beku: 1,
  };
  if (paksa !== undefined) item.dengan_siklusku_beku = paksa;
  const { data: i, error: ei } = await svc.from("order_items").insert(item).select("id, dengan_siklusku_beku").single();
  if (ei) throw ei;
  return { pesananId: o!.id as string, itemId: i!.id as string, beku: i!.dengan_siklusku_beku as boolean };
}

async function akses(produkId: string) {
  const { data } = await svc.from("digital_entitlements")
    .select("id, dengan_siklusku, berlaku_sampai, dicabut_pada, pesanan_id")
    .eq("client_id", ANANDA_CLIENT_ID).eq("product_id", produkId).maybeSingle();
  return data;
}

/** Klien seed selain Ananda (dicari, bukan diasumsikan). */
async function klienLain(): Promise<string> {
  const { data, error } = await svc.from("clients").select("id").neq("id", ANANDA_CLIENT_ID).limit(1).single();
  if (error) throw error;
  return data!.id as string;
}

const kedaluwarsakan = async (produkId: string) => {
  const { error } = await svc.from("digital_entitlements")
    .update({ berlaku_sampai: new Date(Date.now() - 60_000).toISOString() })
    .eq("client_id", ANANDA_CLIENT_ID).eq("product_id", produkId);
  if (error) throw error;
};

async function bersihkan(): Promise<void> {
  await svc.from("cart_items").delete().eq("client_id", ANANDA_CLIENT_ID);
  await svc.from("digital_entitlements").delete().eq("client_id", ANANDA_CLIENT_ID);
  const { data: pesanan } = await svc.from("orders").select("id").eq("client_id", ANANDA_CLIENT_ID);
  for (const p of pesanan ?? []) {
    await svc.from("jejak_pesanan").delete().eq("pesanan_id", p.id);
    await svc.from("notifikasi_pesanan").delete().eq("pesanan_id", p.id);
  }
  await svc.from("orders").delete().eq("client_id", ANANDA_CLIENT_ID);
  while (produkUji.length) {
    await svc.from("digital_products").delete().eq("id", produkUji.pop()!);
  }
}

beforeAll(bersihkan);
afterEach(bersihkan);

describe("pembekuan di order_items", () => {
  it("dengan_siklusku_beku diturunkan dari produk saat item lahir, dan tetap saat centang dicabut", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const { itemId, beku } = await semaiPesananLunas(p);
    expect(beku).toBe(true);
    await setelCentang(p, false);
    const { data } = await svc.from("order_items").select("dengan_siklusku_beku").eq("id", itemId).single();
    expect(data!.dengan_siklusku_beku).toBe(true);
  });

  it("nilai dari pemanggil diabaikan", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: false });
    const { beku } = await semaiPesananLunas(p, true);
    expect(beku).toBe(false);
  });
});

describe("pembekuan di akses (terbitkan_akses_item)", () => {
  it("akses baru mengikuti item beku, bukan setelan produk sesudahnya", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const { itemId } = await semaiPesananLunas(p);
    await setelCentang(p, false);
    const { data } = await svc.rpc("terbitkan_akses_item", { p_item_id: itemId });
    expect(data).toBe("akses_terbit");
    expect((await akses(p))!.dengan_siklusku).toBe(true);
  });

  it("pembelian ulang sesudah kedaluwarsa mengikuti setelan terbaru (2b)", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const pertama = await semaiPesananLunas(p);
    await svc.rpc("terbitkan_akses_item", { p_item_id: pertama.itemId });
    expect((await akses(p))!.dengan_siklusku).toBe(true);

    await kedaluwarsakan(p);
    expect((await akses(p))!.dengan_siklusku).toBe(true); // kedaluwarsa saja tidak mengubahnya

    await setelCentang(p, false);
    const kedua = await semaiPesananLunas(p);
    // Centang dinyalakan lagi SESUDAH item lahir: yang menentukan item beku
    // (false), bukan setelan produk saat penerbitan (true).
    await setelCentang(p, true);
    const { data } = await svc.rpc("terbitkan_akses_item", { p_item_id: kedua.itemId });
    expect(data).toBe("akses_terbit");
    expect((await akses(p))!.dengan_siklusku).toBe(false);
  });

  it("akses aktif yang ditautkan ke pesanan baru naik bila pesanannya bersiklusku (2a)", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: false });
    await svc.from("digital_entitlements").insert({ client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis" });
    expect((await akses(p))!.dengan_siklusku).toBe(false);

    await setelCentang(p, true);
    const { pesananId, itemId } = await semaiPesananLunas(p);
    // Centang dicabut lagi SEBELUM penerbitan: yang menentukan adalah item beku
    // pesanan itu, bukan setelan produk saat penerbitan.
    await setelCentang(p, false);
    const { data } = await svc.rpc("terbitkan_akses_item", { p_item_id: itemId });
    expect(data).toBe("akses_sudah_ada");
    const e = await akses(p);
    expect(e!.pesanan_id).toBe(pesananId);
    expect(e!.dengan_siklusku).toBe(true);
  });

  it("akses aktif yang ditautkan ke pesanan baru tidak pernah turun (2a)", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    await svc.from("digital_entitlements").insert({ client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis" });
    expect((await akses(p))!.dengan_siklusku).toBe(true);

    await setelCentang(p, false);
    const { pesananId, itemId } = await semaiPesananLunas(p);
    const { data } = await svc.rpc("terbitkan_akses_item", { p_item_id: itemId });
    // Penautan 2a benar-benar terjadi — tanpa ini uji lulus juga bila 2a diam.
    expect(data).toBe("akses_sudah_ada");
    const e = await akses(p);
    expect(e!.pesanan_id).toBe(pesananId);
    expect(e!.dengan_siklusku).toBe(true);
  });

  it("mencabut centang tidak mengubah akses yang ada", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const { itemId } = await semaiPesananLunas(p);
    await svc.rpc("terbitkan_akses_item", { p_item_id: itemId });
    await setelCentang(p, false);
    expect((await akses(p))!.dengan_siklusku).toBe(true);
  });

  it("dicabut_pada tidak mengubah dengan_siklusku", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const { itemId } = await semaiPesananLunas(p);
    await svc.rpc("terbitkan_akses_item", { p_item_id: itemId });
    await svc.from("digital_entitlements").update({ dicabut_pada: new Date().toISOString() })
      .eq("client_id", ANANDA_CLIENT_ID).eq("product_id", p);
    expect((await akses(p))!.dengan_siklusku).toBe(true);
  });
});

describe("pembekuan di akses (ambil_produk_gratis)", () => {
  it("produk gratis bercentang → akses dengan_siklusku; ambil ulang sesudah kedaluwarsa mengikuti setelan terbaru", async () => {
    const p = await semaiProduk({ harga: 0, bulan: 1, siklusku: true });
    const ananda = await signInAs(KLIEN);
    const { error } = await ananda.rpc("ambil_produk_gratis", { p_product_id: p });
    expect(error).toBeNull();
    expect((await akses(p))!.dengan_siklusku).toBe(true);

    await setelCentang(p, false);
    expect((await akses(p))!.dengan_siklusku).toBe(true);

    await kedaluwarsakan(p);
    // Kedaluwarsa saja (bukan terbit ulang) tidak boleh menghitung ulang dari
    // produk — yang kini tanpa centang.
    expect((await akses(p))!.dengan_siklusku).toBe(true);
    const ulang = await ananda.rpc("ambil_produk_gratis", { p_product_id: p });
    expect(ulang.error).toBeNull();
    expect((await akses(p))!.dengan_siklusku).toBe(false);
  });
});

describe("punya_siklusku (sesi klien, bukan service role)", () => {
  it("true untuk akses aktif dengan_siklusku", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    await svc.from("digital_entitlements").insert({ client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis" });
    const { data, error } = await (await signInAs(KLIEN)).rpc("punya_siklusku");
    expect(error).toBeNull();
    expect(data).toBe(true);
  });

  it.each([
    ["kedaluwarsa", true, { berlaku_sampai: new Date(Date.now() - 60_000).toISOString() }],
    ["dicabut", true, { dicabut_pada: new Date().toISOString() }],
    ["tanpa Siklusku", false, {}],
  ] as const)("false untuk akses %s", async (_, siklusku, kolom) => {
    const p = await semaiProduk({ harga: 10_000, siklusku });
    await svc.from("digital_entitlements").insert({ client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis", ...kolom });
    // Barisnya memang bersiklusku: false di bawah datang dari kedaluwarsa /
    // pencabutan, bukan dari dengan_siklusku yang kebetulan false.
    if (siklusku) expect((await akses(p))!.dengan_siklusku).toBe(true);
    const { data, error } = await (await signInAs(KLIEN)).rpc("punya_siklusku");
    expect(error).toBeNull();
    expect(data).toBe(false);
  });

  it("akses bersiklusku milik klien LAIN tidak dihitung", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const lain = await klienLain();
    await svc.from("digital_entitlements").insert({ client_id: lain, product_id: p, sumber: "gratis" });
    const { data: baris } = await svc.from("digital_entitlements").select("dengan_siklusku").eq("client_id", lain).eq("product_id", p).single();
    expect(baris!.dengan_siklusku).toBe(true);
    const { data, error } = await (await signInAs(KLIEN)).rpc("punya_siklusku");
    expect(error).toBeNull();
    expect(data).toBe(false);
  });

  it("klien membaca dengan_siklusku baris aksesnya sendiri lewat sesinya (RLS)", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    await svc.from("digital_entitlements").insert({ client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis" });
    const { data, error } = await (await signInAs(KLIEN)).from("digital_entitlements")
      .select("dengan_siklusku").eq("product_id", p).maybeSingle();
    expect(error).toBeNull();
    expect(data?.dengan_siklusku).toBe(true);
  });

  it("sesi admin bisa menyalakan dan mematikan sertakan_siklusku (RLS staf)", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: false });
    const admin = await signInAs("admin@padma.test");
    // `.select()` sesudah update: RLS yang menolak memulangkan NOL baris tanpa
    // galat — tanpa ini, centang di panel "tersimpan" padahal tidak.
    const nyala = await admin.from("digital_products").update({ sertakan_siklusku: true }).eq("id", p).select("sertakan_siklusku");
    expect(nyala.error).toBeNull();
    expect(nyala.data).toEqual([{ sertakan_siklusku: true }]);
    const mati = await admin.from("digital_products").update({ sertakan_siklusku: false }).eq("id", p).select("sertakan_siklusku");
    expect(mati.error).toBeNull();
    expect(mati.data).toEqual([{ sertakan_siklusku: false }]);
  });

  it("anon membaca sertakan_siklusku produk tayang", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const { data, error } = await anonClient().from("digital_products")
      .select("sertakan_siklusku").eq("id", p).maybeSingle();
    expect(error).toBeNull();
    expect(data?.sertakan_siklusku).toBe(true);
  });
});

/**
 * Tombol admin "Berikan Siklusku ke pembeli aktif" (spec revisi 5). Satu-satunya
 * jalan selain penerbitan yang boleh mengubah dengan_siklusku — lewat penanda
 * transaksi yang hanya dipasang RPC ini.
 */
describe("berikan_siklusku_pembeli_aktif", () => {
  const LAMPAU = () => new Date(Date.now() - 60_000).toISOString();
  const barisKlien = async (klienId: string, produkId: string) =>
    (await svc.from("digital_entitlements").select("dengan_siklusku").eq("client_id", klienId).eq("product_id", produkId).single()).data!.dengan_siklusku;

  it("hanya akses AKTIF produk itu yang belum bersiklusku yang diberi; klik kedua memulangkan 0", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: false });
    const q = await semaiProduk({ harga: 10_000, siklusku: false });
    const lain = await klienLain();
    await svc.from("digital_entitlements").insert([
      { client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis" },
      { client_id: lain, product_id: p, sumber: "gratis", berlaku_sampai: LAMPAU() },
      { client_id: ANANDA_CLIENT_ID, product_id: q, sumber: "gratis" },
    ]);
    await setelCentang(p, true);
    await setelCentang(q, true);

    const admin = await signInAs("admin@padma.test");
    const pertama = await admin.rpc("berikan_siklusku_pembeli_aktif", { p_product_id: p });
    expect(pertama.error).toBeNull();
    expect(pertama.data).toBe(1);
    expect(await barisKlien(ANANDA_CLIENT_ID, p)).toBe(true);
    expect(await barisKlien(lain, p)).toBe(false); // kedaluwarsa: tidak diberi
    expect(await barisKlien(ANANDA_CLIENT_ID, q)).toBe(false); // produk lain: tidak disentuh

    const kedua = await admin.rpc("berikan_siklusku_pembeli_aktif", { p_product_id: p });
    expect(kedua.error).toBeNull();
    expect(kedua.data).toBe(0);
  });

  it("akses yang dicabut tidak diberi", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: false });
    await svc.from("digital_entitlements").insert({
      client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis", dicabut_pada: new Date().toISOString(),
    });
    await setelCentang(p, true);
    const { data, error } = await (await signInAs("admin@padma.test")).rpc("berikan_siklusku_pembeli_aktif", { p_product_id: p });
    expect(error).toBeNull();
    expect(data).toBe(0);
    expect(await barisKlien(ANANDA_CLIENT_ID, p)).toBe(false);
  });

  it("klien yang memanggil langsung ditolak 42501", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: true });
    const { error } = await (await signInAs(KLIEN)).rpc("berikan_siklusku_pembeli_aktif", { p_product_id: p });
    expect(error?.code).toBe("42501");
  });

  it("produk tanpa centang ditolak", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: false });
    const { error } = await (await signInAs("admin@padma.test")).rpc("berikan_siklusku_pembeli_aktif", { p_product_id: p });
    expect(error?.message).toContain("tidak menyertakan Siklusku");
  });

  it("sesudah diberikan: kedaluwarsa tidak menghapusnya, dan update langsung tetap diabaikan", async () => {
    const p = await semaiProduk({ harga: 10_000, siklusku: false });
    await svc.from("digital_entitlements").insert({ client_id: ANANDA_CLIENT_ID, product_id: p, sumber: "gratis" });
    await setelCentang(p, true);
    await (await signInAs("admin@padma.test")).rpc("berikan_siklusku_pembeli_aktif", { p_product_id: p });
    await kedaluwarsakan(p);
    expect((await akses(p))!.dengan_siklusku).toBe(true);
    await svc.from("digital_entitlements").update({ dengan_siklusku: false })
      .eq("client_id", ANANDA_CLIENT_ID).eq("product_id", p);
    expect((await akses(p))!.dengan_siklusku).toBe(true);
  });
});
