# Addon Siklusku per produk — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin dan owner mencentang "Sertakan Siklusku" pada produk mana pun. Pembeli mendapat Siklusku dari aksesnya, dengan status yang dibekukan saat beli. Gerbang `/siklusku` membaca `punya_siklusku()`, bukan env.

**Architecture:** Satu migrasi menambah `digital_products.sertakan_siklusku`, `order_items.dengan_siklusku_beku`, dan `digital_entitlements.dengan_siklusku`. Dua trigger membekukan nilainya, sehingga `buat_pesanan_keranjang`, `terbitkan_akses_item`, dan `ambil_produk_gratis` **tidak** didefinisikan ulang. Fungsi `punya_siklusku()` menjadi satu-satunya pertanyaan gerbang. Sisi TypeScript hanya mengganti sumber keputusan dan menambah centang, tombol, serta lencana.

**Tech Stack:** Postgres/Supabase (plpgsql, trigger, RLS), Next.js 16.3, vitest (`test:murni` untuk uji murni, `vitest run` + globalSetup untuk uji DB di instans sendiri).

**Spec:** `docs/superpowers/specs/2026-11-23-siklusku-design.md` (revisi 4, bagian "Addon per produk")

## Global Constraints

- Nama migrasi: `web/supabase/migrations/20261123100000_siklusku_addon.sql`. Berkas ini hanya menambah, tanpa `drop` kolom atau fungsi lama.
- **Jangan** mendefinisikan ulang `buat_pesanan_keranjang`, `terbitkan_akses_item`, atau `ambil_produk_gratis`. Pembekuan hanya lewat trigger.
- `order_items.dengan_siklusku_beku` **selalu** diturunkan dari produk saat INSERT. Nilai dari pemanggil diabaikan.
- Aturan `digital_entitlements.dengan_siklusku` mengikuti spec persis:
  - INSERT → nilai sumber;
  - `diberikan_pada` berubah → nilai sumber;
  - hanya `pesanan_id` yang berubah → `lama OR sumber`;
  - selain itu → tetap.
  - Nilai sumber: bila `sumber = 'beli'` dan `pesanan_id` terisi → `bool_or(dengan_siklusku_beku)` item pesanan itu untuk produk yang sama (null → false); selain itu → `sertakan_siklusku` produk (null → false).
- `punya_siklusku()`: `language sql stable security definer set search_path = public`, `revoke all … from public, anon`, `grant execute … to authenticated`.
- Env `SIKLUSKU_PRODUK_ID` dan fungsi `idProdukSiklusku` dihapus seluruhnya.
- HTML app tidak pernah di-commit (repo publik). Uji yang butuh HTML memakai unggahan ke instans lokal.
- **Uji DB hanya di instans Supabase milik worktree ini** (`project_id = "web-addon"`, port 547xx). Jangan sentuh instans `web` (54321, dipegang CleanMyMac) maupun `web-p4` (545xx). Jangan jalankan `npm test` penuh.
- `supabase/config.toml` yang diubah untuk instans ini di-`--skip-worktree` dan **dipulihkan** sebelum worktree dihapus. Berkas itu tidak pernah di-commit.
- Wajib: `npx tsc --noEmit` dan `npx eslint <berkas yang disentuh>`, tanpa galat.

## Review Focus

1. **Centang dicabut sesudah orang membeli.** Pembeli lama tetap bisa membuka Siklusku sampai aksesnya habis. Diuji di Task 1 ("mencabut centang tidak mengubah akses yang ada").
2. **Pembelian ulang sesudah kedaluwarsa, saat setelan sudah berubah.** Mengikuti setelan terbaru. Diuji di Task 1 (cabang 2b dan pengambilan gratis ulang).
3. **Akses aktif ditautkan ke pesanan baru (cabang 2a).** Status tidak pernah turun. Diuji di Task 1.
4. **Lebih dari satu produk tayang bercentang.** Pengunjung yang ditolak diarahkan ke `/produk`, bukan ke salah satunya secara acak. Diuji di Task 2 (`tujuanTolakSiklusku`).
5. **Admin menyimpan form tanpa menyentuh centang.** Nilainya tidak berubah. Satu-satunya pemanggil `perbaruiProduk`/`simpanProduk` adalah `FormProduk`, yang selalu merender centangnya. Diuji lewat sesi admin di Task 3, dan diperiksa manual di Task 4.

---

### Task 1: Migrasi addon + uji DB di instans sendiri

**Files:**
- Create: `web/supabase/migrations/20261123100000_siklusku_addon.sql`
- Create: `web/tests/siklusku-addon-db.test.ts`
- Modify (lokal saja, `--skip-worktree`): `web/supabase/config.toml`, `web/.env.local`

**Interfaces:**
- Produces (SQL):
  - kolom `digital_products.sertakan_siklusku boolean not null default false`;
  - kolom `order_items.dengan_siklusku_beku boolean not null default false`;
  - kolom `digital_entitlements.dengan_siklusku boolean not null default false`;
  - fungsi `public.punya_siklusku() returns boolean`.
- Produces (instans): Supabase lokal `web-addon`. API di `http://127.0.0.1:54721`, DB di port 54722; port lain digeser +400 dari bawaan.

- [ ] **Step 1: Hidupkan instans sendiri**

Di `web/supabase/config.toml` (worktree), ubah `project_id = "web-addon"` dan geser setiap port 543xx menjadi 547xx (api 54721, db 54722, shadow 54720, pooler 54729, studio 54723, inbucket 54724, analytics 54727). Jalankan `git update-index --skip-worktree supabase/config.toml`, lalu `npx supabase start`. Isi `web/.env.local` dengan URL, anon key, dan service role dari `npx supabase status -o env`.

Expected: `npx supabase status` menampilkan API URL `http://127.0.0.1:54721`.

- [ ] **Step 2: Tulis uji DB yang gagal, `tests/siklusku-addon-db.test.ts`**

Ikuti pola `tests/produk-masa-berlaku-pesanan-db.test.ts`: `svc = createAdminSupabase()`, klien `ananda@padma.test` dengan `ANANDA_CLIENT_ID`, `signInAs`, semai produk, harga, dan pesanan lunas lewat svc, lalu bersihkan di `afterEach`. Kasus:

```ts
describe("pembekuan di order_items", () => {
  it("dengan_siklusku_beku diturunkan dari produk saat item lahir, dan tetap saat centang dicabut", …);
  it("nilai dari pemanggil diabaikan (produk tanpa centang + insert dengan_siklusku_beku: true → false)", …);
});
describe("pembekuan di akses (terbitkan_akses_item)", () => {
  it("akses baru mengikuti item beku, bukan setelan produk sesudahnya", …);          // item beku true, produk lalu false → akses true
  it("pembelian ulang sesudah kedaluwarsa mengikuti setelan terbaru (2b)", …);        // akses true kedaluwarsa, item baru beku false → false
  it("akses aktif yang ditautkan ke pesanan baru tidak pernah turun (2a)", …);        // gratis aktif false + item beku true → true; aktif true + item beku false → true
  it("mencabut centang tidak mengubah akses yang ada", …);
  it("dicabut_pada tidak mengubah dengan_siklusku", …);
});
describe("pembekuan di akses (ambil_produk_gratis)", () => {
  it("produk gratis bercentang → akses dengan_siklusku; ambil ulang sesudah kedaluwarsa mengikuti setelan terbaru", …);
});
describe("punya_siklusku (sesi klien, bukan service role)", () => {
  it("true untuk akses aktif dengan_siklusku", …);
  it.each(["kedaluwarsa", "dicabut", "tanpa Siklusku"])("false untuk akses %s", …);
  it("klien membaca dengan_siklusku baris aksesnya sendiri lewat sesinya (RLS)", …);
  it("anon membaca sertakan_siklusku produk tayang", …);
});
```

Setiap `it` menyatakan nilai yang diharapkan secara eksplisit (`toBe(true)` / `toBe(false)`) dari baris yang dibaca ulang.

- [ ] **Step 3: Jalankan dan pastikan gagal**

Run: `npx vitest run tests/siklusku-addon-db.test.ts`
Expected: FAIL karena kolom `sertakan_siklusku` atau fungsi `punya_siklusku` tidak ada.

- [ ] **Step 4: Tulis migrasinya**

Isi migrasi:
- tiga kolom di atas;
- `public.bekukan_siklusku_item()` sebagai trigger `BEFORE INSERT` pada `order_items`. Untuk `jenis = 'produk_digital'`, isi `NEW.dengan_siklusku_beku := coalesce(sertakan_siklusku produk, false)`; untuk jenis lain, `false`;
- `public.bekukan_siklusku_akses()` sebagai trigger `BEFORE INSERT OR UPDATE` pada `digital_entitlements`, mengikuti aturan di Global Constraints persis;
- `public.punya_siklusku()`;
- komentar pada setiap kolom dan fungsi yang menjelaskan kenapa nilainya dibekukan (spec revisi 4).

Kedua fungsi trigger memakai `security definer set search_path = public`, karena membaca tabel lain di bawah hak pemanggil apa pun. Terapkan dengan `npx supabase migration up` (bukan `db reset`).

- [ ] **Step 5: Jalankan dan pastikan lulus**

Run: `npx vitest run tests/siklusku-addon-db.test.ts`
Expected: PASS semua.

Run juga `npx vitest run tests/produk-masa-berlaku-pesanan-db.test.ts tests/produk-ambil-gratis.test.ts tests/pesanan-rekonsiliasi-entitlement.test.ts`.
Expected: PASS, artinya trigger tidak memecah jalur penerbitan yang ada.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20261123100000_siklusku_addon.sql tests/siklusku-addon-db.test.ts
git commit -m "siklusku: addon per produk — kolom, pembekuan lewat trigger, punya_siklusku()"
```

### Task 2: Gerbang membaca `punya_siklusku`, tanpa env

**Files:**
- Modify: `web/src/lib/siklusku/akses.ts`, `web/src/app/siklusku/route.ts`, `web/.env.example`
- Test: `web/tests/siklusku-akses.test.ts`

**Interfaces:**
- Consumes: `punya_siklusku()` (Task 1); kolom `sertakan_siklusku`.
- Produces (`@/lib/siklusku/akses`):
  - `putuskanAksesSiklusku(a: { peran: AppRole | null; punya: boolean }): "buka" | "tolak"`. Admin dan owner → buka; klien dengan `punya` → buka; selain itu → tolak.
  - `tujuanTolakSiklusku(slugTayang: string[]): string`. Tepat satu → `/produk/<slug>`; selain itu → `/produk`.
  - `idProdukSiklusku` **dihapus**.

- [ ] **Step 1: Ubah uji murni**

Hapus `describe("idProdukSiklusku")`. Ganti kasus `putuskanAksesSiklusku`:
- `{ peran: null, punya: false }` → tolak;
- `{ peran: "klien", punya: true }` → buka;
- `{ peran: "klien", punya: false }` → tolak;
- `{ peran: "admin", punya: false }` → buka;
- `{ peran: "owner", punya: false }` → buka.

Ganti kasus `tujuanTolakSiklusku`:
- `["paket-siklusku"]` → `"/produk/paket-siklusku"`;
- `[]` → `"/produk"`;
- `["a", "b"]` → `"/produk"`.

- [ ] **Step 2: Pastikan gagal**

Run: `npm run test:murni -- tests/siklusku-akses.test.ts`
Expected: FAIL. Bentuk argumen lama, dan larik slug belum didukung.

- [ ] **Step 3: Ubah `akses.ts` dan `route.ts`**

Di `route.ts`:
- RPC `punya_siklusku` (tanpa argumen) hanya untuk peran klien; `error` → `sedangGangguan()`;
- tolak: `createPublikSupabase().from("digital_products").select("slug").eq("aktif", true).eq("sertakan_siklusku", true).order("urutan")` → `tujuanTolakSiklusku(slug[])`;
- hapus semua rujukan ke `idProduk`.

Hapus blok `SIKLUSKU_PRODUK_ID` dari `.env.example`, lalu perbarui komentar kepala `route.ts` (revisi 4).

- [ ] **Step 4: Lulus, tsc, lint, commit**

Run: `npm run test:murni -- tests/siklusku-akses.test.ts && npx tsc --noEmit && npx eslint src/lib/siklusku/akses.ts src/app/siklusku/route.ts tests/siklusku-akses.test.ts`
Expected: PASS, tanpa galat. `grep -rn "SIKLUSKU_PRODUK_ID\|idProdukSiklusku" src tests .env.example` memulangkan kosong.

```bash
git add src/lib/siklusku/akses.ts src/app/siklusku/route.ts tests/siklusku-akses.test.ts .env.example
git commit -m "siklusku: gerbang membaca punya_siklusku, env SIKLUSKU_PRODUK_ID dihapus"
```

### Task 3: Centang admin, tombol Passport, lencana publik

**Files:**
- Modify: `web/src/lib/admin/produk-admin.ts` (`ProdukKelola` + select), `web/src/app/admin/produk/form-produk.tsx`, `web/src/app/admin/produk/aksi.ts` (`simpanProduk`, `perbaruiProduk`)
- Modify: `web/src/app/passport/produk/[slug]/page.tsx`
- Modify: `web/src/lib/produk/katalog.ts` (`ProdukPublik`, `KOLOM_PRODUK`), `web/src/app/produk/[slug]/page.tsx`
- Test: `web/tests/siklusku-addon-db.test.ts` (tambahan)

**Interfaces:**
- Consumes: kolom `sertakan_siklusku` dan `dengan_siklusku` (Task 1).
- Produces:
  - `ProdukKelola.sertakanSiklusku: boolean`;
  - `ProdukPublik.sertakanSiklusku: boolean`;
  - field form `name="sertakan_siklusku"` (checkbox, `value="1"`).

- [ ] **Step 1: Uji DB sesi admin (gagal dulu)**

Tambahkan `it("sesi admin bisa menyalakan dan mematikan sertakan_siklusku (RLS staf)")` dengan `signInAs(<akun admin seed>)`. Ia meng-update `sertakan_siklusku` produk uji lewat sesi itu, lalu membaca ulang lewat svc. Bila policy sudah mengizinkan, uji ini lulus seketika; catat itu dan lanjutkan. Uji ini pagar regresi, bukan RED fitur.

- [ ] **Step 2: Admin**

- `ProdukKelola` mendapat `sertakanSiklusku`, dibaca dari kolom `sertakan_siklusku` di query admin.
- `FormProduk` merender `<label><input type="checkbox" name="sertakan_siklusku" value="1" defaultChecked={produk?.sertakanSiklusku ?? false}> Sertakan Siklusku</label>`, dengan satu kalimat bantuan: "Pembeli produk ini juga mendapat akses Siklusku. Mencabut centang tidak mencabut akses pembeli lama."
- `simpanProduk` dan `perbaruiProduk` menulis `sertakan_siklusku: formData.get("sertakan_siklusku") === "1"`.

- [ ] **Step 3: Passport**

Di halaman produk Passport, ganti syarat `produk.id === idProdukSiklusku()` dengan `pemilik && aksesSiklusku`. Nilai `aksesSiklusku` dibaca dari `from("digital_entitlements").select("dengan_siklusku").eq("product_id", produk.id).maybeSingle()` lewat sesi klien (RLS "klien baca miliknya").

- [ ] **Step 4: Lencana publik**

Tambahkan `sertakan_siklusku` ke `KOLOM_PRODUK` dan petakan ke `ProdukPublik.sertakanSiklusku`. Di `/produk/[slug]`, tampilkan lencana "Termasuk Siklusku" di bawah judul bila true, dengan gaya lencana yang sudah ada di halaman itu.

- [ ] **Step 5: Uji, tsc, lint, commit**

Run: `npx vitest run tests/siklusku-addon-db.test.ts && npx tsc --noEmit && npx eslint <berkas Task 3>`
Expected: PASS, tanpa galat.

```bash
git add src/lib/admin/produk-admin.ts src/app/admin/produk "src/app/passport/produk/[slug]/page.tsx" src/lib/produk/katalog.ts "src/app/produk/[slug]/page.tsx" tests/siklusku-addon-db.test.ts
git commit -m "siklusku: centang addon di form produk, tombol Passport dari akses, lencana publik"
```

### Task 4: Dokumentasi + verifikasi ujung-ke-ujung dengan akun sungguhan

**Files:**
- Modify: `web/README.md` (bagian Deploy → Siklusku)

- [ ] **Step 1: README**

- Ganti langkah 1 dan 2 dengan langkah dari spec: migrasi revisi 4 dijalankan di produksi **sebelum** deploy; centang addon di form produk.
- Hapus semua sebutan `SIKLUSKU_PRODUK_ID`.
- Tambahkan kalimat bahwa produk gratis yang dicentang memberi Siklusku gratis.

- [ ] **Step 2: Unggah HTML ke instans lokal**

Run (dari `web/`): `npm run siklusku:unggah -- <salinan kerja> --ya`. `.env.local` menunjuk ke instans `web-addon`, dan salinan kerjanya ada di checkout utama, di `web/.siklusku/siklusku.html`.
Expected: `Terunggah: 127.0.0.1:54721 → produk-berkas/siklusku/siklusku.html`.

- [ ] **Step 3: Alur berakun di peramban (Playwright, skrip sekali pakai di scratchpad)**

Jalankan `npx next dev -p 3456`. Siapkan produk uji `aktif`, berharga 0, dengan `sertakan_siklusku = true`, lalu uji berurutan:
1. admin → `/siklusku` 200;
2. klien tanpa akses → redirect ke `/produk/<slug>`;
3. klien ambil gratis → `/siklusku` 200, dan tombol "Buka Siklusku" tampil di Passport;
4. centang produk dicabut → klien tetap 200;
5. akses dicabut (svc) → redirect, dan SW menghapus salinan;
6. keluar → `/siklusku` → login lewat `/masuk` → mendarat di `/siklusku`.

Expected: keenamnya sesuai.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs(siklusku): addon per produk — urutan rilis migrasi lalu kode"
```

## Tindak Lanjut

- Migrasi revisi 4 ke produksi adalah langkah manusia dengan prosedur rilis 19 Nov (backup, dry-run, push dari folder sementara).
- `supabase/config.toml` worktree dipulihkan (`git update-index --no-skip-worktree` + `git checkout`), dan instans `web-addon` dihentikan sebelum worktree dihapus.
