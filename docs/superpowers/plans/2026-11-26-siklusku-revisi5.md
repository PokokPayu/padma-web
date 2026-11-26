# Siklusku revisi 5 — Rencana Implementasi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Siklusku mudah ditemukan pembeli (Pembelian Saya, kartu katalog, arah perpanjangan), dan admin bisa memberi Siklusku kepada pembeli aktif suatu produk lewat satu tombol yang dipakai secara sadar.

**Architecture:** Satu migrasi kecil mendefinisikan ulang trigger `bekukan_siklusku_akses` supaya menerima nilai apa adanya hanya di bawah penanda transaksi `padma.siklusku_manual`, ditambah RPC `berikan_siklusku_pembeli_aktif` yang memasang penanda itu. Sisi TypeScript menambah tombol admin dan kolom pembeli, kartu di Pembelian Saya, lencana kartu katalog, dan arah tolak ke produk milik pembeli.

**Tech Stack:** Postgres/Supabase (plpgsql, trigger, `set_config`), Next.js 16.3, vitest.

**Spec:** `docs/superpowers/specs/2026-11-23-siklusku-design.md` (bagian "Revisi 5")

## Global Constraints

- Migrasi: `web/supabase/migrations/20261126100000_siklusku_berikan_pembeli.sql`, hanya menambah atau mendefinisikan ulang fungsi milik Siklusku. Fungsi pembayaran tetap tidak disentuh.
- Penanda transaksi: `padma.siklusku_manual`, dipasang dengan `set_config('padma.siklusku_manual', 'on', true)` dan hanya di dalam `berikan_siklusku_pembeli_aktif`.
- RPC itu galat `42501` bila `user_role()` bukan admin/owner, dan galat `P0001` dengan pesan `Produk ini tidak menyertakan Siklusku.` bila `sertakan_siklusku = false`.
- Teks tombol: `Berikan Siklusku ke N pembeli aktif`. Konfirmasi: `Berikan akses Siklusku kepada N pembeli aktif produk ini? Pembelian baru tetap mengikuti centang.` Kolom tabel: `Siklusku`, dengan isi `✓` atau `—`.
- Uji DB hanya di instans worktree. Instans `web-addon` (port 547xx) dipakai ulang: `project_id = "web-addon"` beserta port 547xx di `config.toml` (skip-worktree), dan `.env.local` mengarah ke 54721 dengan `SUPABASE_DB_URL` ke 54722. Jangan jalankan `npm test` penuh.
- Wajib: `npx tsc --noEmit` dan eslint pada berkas yang disentuh.
- HTML app tidak pernah di-commit.

## Review Focus

1. **Pembeli aktif yang sudah punya Siklusku** tidak dihitung dan tidak berubah oleh tombol. Diuji di Task 1.
2. **Akses yang kedaluwarsa atau dicabut** tidak diberi Siklusku oleh tombol. Diuji di Task 1.
3. **Tombol diklik dua kali.** Klik kedua memulangkan 0, tanpa galat. Diuji di Task 1.
4. **Klien memanggil RPC langsung.** Ditolak dengan galat `42501`. Diuji di Task 1.
5. **Pembeli kedaluwarsa dengan beberapa produk bersiklusku** diarahkan ke yang paling baru diberikan dan masih tayang. Diuji di Task 3 (murni) dan diperiksa lewat harness di Task 4.

---

### Task 1: Migrasi + uji DB (RPC baru dan pengetatan lima butir)

**Files:**
- Create: `web/supabase/migrations/20261126100000_siklusku_berikan_pembeli.sql`
- Modify: `web/tests/siklusku-addon-db.test.ts`
- Lokal: `web/supabase/config.toml` (skip-worktree), `web/.env.local`

**Interfaces:**
- Produces: `public.berikan_siklusku_pembeli_aktif(p_product_id uuid) returns integer`, di-grant ke `authenticated`.

- [ ] **Step 1: Hidupkan instans `web-addon` di worktree ini**, mengikuti resep di Global Constraints, lalu jalankan `npx supabase start`.
- [ ] **Step 2: Tulis uji yang gagal** di `describe("berikan_siklusku_pembeli_aktif")`. Kasus:
  - **Admin.** Produk P bercentang, dengan akses yang dibuat **sebelum** centang (semuanya `false`):
    - akses aktif milik Ananda;
    - akses kedaluwarsa dan akses dicabut milik klien lain;
    - akses aktif atas produk Q.

    Hasil yang diharapkan: RPC memulangkan `1`, hanya akses aktif P yang menjadi `true`, sisanya tetap `false`. Panggilan kedua memulangkan `0`.
  - **Klien** (sesi Ananda) → `error.code === "42501"`.
  - **Produk tanpa centang** → `error.message` memuat `tidak menyertakan Siklusku`.
  - **Sesudah diberikan,** pembaruan biasa (kedaluwarsa via svc) mempertahankan `true`, dan update langsung `dengan_siklusku=false` via svc tetap diabaikan, sehingga nilainya masih `true`.
- [ ] **Step 3: Perketat uji yang ada**, sesuai lima butir spec:
  - (a) di uji ambil gratis, sesudah `kedaluwarsakan(p)` → `true`;
  - (b) di uji 2b, centang produk dinyalakan lagi sesudah item kedua lahir dan sebelum penerbitan, dengan hasil tetap `false`;
  - (c) di uji 2a tidak-turun, periksa `data === "akses_sudah_ada"` dan `pesanan_id` tertaut;
  - (d) di kasus `false` `punya_siklusku`, periksa dulu bahwa barisnya `dengan_siklusku === true` (khusus kasus kedaluwarsa dan dicabut);
  - (e) kasus baru: akses `dengan_siklusku` milik klien lain (id dicari via svc, `neq` Ananda) → `punya_siklusku` Ananda bernilai `false`.
- [ ] **Step 4: Jalankan dan pastikan uji RPC gagal** karena fungsinya belum ada. Uji pengetatan boleh langsung lulus, karena perilakunya sudah benar; catat itu.
- [ ] **Step 5: Tulis migrasinya.** Isinya:
  - `bekukan_siklusku_akses` didefinisikan ulang dengan satu cabang baru di awal: `UPDATE` di bawah penanda `on` mengembalikan `new` apa adanya;
  - RPC dengan galat dan perilaku persis seperti di Global Constraints. Ia memakai `get diagnostics … row_count` dan memasang penanda `off` lagi sebelum kembali;
  - `revoke all … from public, anon` dan `grant execute … to authenticated`.

  Terapkan dengan `npx supabase migration up`.
- [ ] **Step 6: Lulus.** Run: `npx vitest run tests/siklusku-addon-db.test.ts tests/produk-masa-berlaku-pesanan-db.test.ts tests/produk-ambil-gratis.test.ts tests/pesanan-rekonsiliasi-entitlement.test.ts`. Expected: PASS.
- [ ] **Step 7: Commit** migrasi + uji.

### Task 2: Tombol admin + kolom Siklusku di tabel pembeli

**Files:**
- Modify: `web/src/app/admin/produk/aksi.ts`, menambah `berikanSiklusku(produkId: string): Promise<{ ok: true; jumlah: number } | Gagal>`
- Create: `web/src/app/admin/produk/[id]/tombol-berikan-siklusku.tsx` (client)
- Modify: `web/src/app/admin/produk/[id]/page.tsx`. `daftarPembeli` juga membaca `dengan_siklusku`, `dicabut_pada`, dan `berlaku_sampai`; dari situ dihitung `belumSiklusku`, dan kolom `Siklusku` ditambahkan.
- Test: `web/tests/admin-produk-siklusku.test.ts`

- [ ] **Step 1: Uji yang gagal.**
  - `berikanSiklusku` dengan sesi admin, atas produk bercentang dengan satu akses aktif tanpa Siklusku → `{ ok: true, jumlah: 1 }`, dan barisnya `true`.
  - Produk tanpa centang → `{ ok: false }` dengan pesan memuat `tidak menyertakan Siklusku`.
- [ ] **Step 2: Implementasi.**
  - Action: `requireRole(["admin","owner"])` → RPC.
  - Pemetaan galat: `42501` → `Hak akses ditolak.`; galat lain → pesan dari basis data.
  - Sesudahnya: `revalidatePath("/admin/produk/[id]", "page")`.
  - Tombol hanya dirender bila `produk.sertakanSiklusku && belumSiklusku > 0`, dengan teks dan konfirmasi persis seperti di Global Constraints (`window.confirm`).
- [ ] **Step 3: Lulus, lalu tsc, eslint, dan commit.**

### Task 3: Pembelian Saya, lencana katalog, arah ke produk milik pembeli

**Files:**
- Modify: `web/src/lib/siklusku/akses.ts`, menjadi `tujuanTolakSiklusku(slugTayang: string[], slugMilik: string | null = null): string`. `slugMilik` terisi → `/produk/<slugMilik>`; selain itu aturan lama.
- Modify: `web/src/app/siklusku/route.ts`. Untuk peran klien yang ditolak:
  - baca akses miliknya `dengan_siklusku` lewat sesinya, diurutkan `diberikan_pada desc`;
  - lewat klien publik, ambil produk `aktif` di antaranya;
  - `slugMilik` adalah yang pertama menurut urutan akses.
- Modify: `web/src/app/passport/produk/page.tsx` (kartu Siklusku bila `punya_siklusku()`), `web/src/app/produk/kartu-produk.tsx` (lencana).
- Test: `web/tests/siklusku-akses.test.ts`

- [ ] **Step 1: Uji murni yang gagal:**
  - `tujuanTolakSiklusku(["a","b"], "milik")` → `"/produk/milik"`;
  - `tujuanTolakSiklusku(["a"], null)` → `"/produk/a"`.
- [ ] **Step 2: Implementasi** keempat berkas. Kartu Passport memakai gaya kartu Siklusku yang sudah ada di halaman detail. Lencana katalog memakai gaya lencana halaman produk.
- [ ] **Step 3: Lulus, lalu tsc, eslint, regresi uji produk** (berkas `produk-*`, `landing*`, `admin-produk*`, `siklusku*`), dan commit.

### Task 4: README + verifikasi ujung-ke-ujung

- [ ] **Step 1: README.** Di bagian Siklusku: tombol "Berikan Siklusku ke pembeli aktif", dan bahwa migrasi `20261126100000` didorong **bersama** migrasi addon ke produksi.
- [ ] **Step 2: Harness lokal** (scratchpad, `next dev` + `web-addon`), dengan Ananda punya akses lama tanpa Siklusku:
  1. Pembelian Saya tanpa kartu Siklusku;
  2. admin mencentang lalu menekan tombol, dan konfirmasi diterima;
  3. Pembelian Saya kini menampilkan kartu Siklusku, dan `/siklusku` menjawab 200;
  4. kartu katalog menampilkan lencana;
  5. akses dibuat kedaluwarsa → `/siklusku` mendarat di `/produk/<slug produk itu>`.

  Expected: semuanya lulus.
- [ ] **Step 3: Commit README.**

## Tindak Lanjut

- Sesudah merge: dorong migrasi `20261126100000` ke dev, push `development`, lalu jalankan ulang harness dev. Sesudah itu, rilis produksi dengan **dua** migrasi sekaligus.
