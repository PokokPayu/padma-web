# Siklusku di `padmawellnessid.com/siklusku` — khusus pembeli produk tertentu

Tanggal: 23 November 2026.
Status: revisi 5 — disetujui pemilik 26 Nov. Gerbang login + pembelian berlaku sejak rilis.
- Revisi 5 (26 Nov): Siklusku tampil di "Pembelian Saya" dan di kartu katalog; pembeli yang
  aksesnya habis diarahkan ke produk miliknya; tombol admin **"Berikan Siklusku ke pembeli
  aktif"**; uji pembekuan diperketat. Lihat bagian "Revisi 5".
- Revisi 4 (23 Nov, sesudah merge d59a6a5): admin memilih produk mana yang **menyertakan
  Siklusku** lewat centang di form produk, dan statusnya **dibekukan saat beli**. Env
  `SIKLUSKU_PRODUK_ID` dihapus. Lihat bagian "Addon per produk (revisi 4)". Bagian lain di
  bawah yang masih menyebut "produk Siklusku" atau `SIKLUSKU_PRODUK_ID` digantikan
  bagian itu.
- Revisi 1 (b33988d) masih berupa tahap gratis-publik. Pemilik repo membatalkannya karena
  alur ini "sudah fix sesuai keinginan klien".
- Revisi 3 lahir dari tinjauan akhir. Repo `padma-web` **publik**, jadi HTML app berbayar
  tidak boleh ada di git. Pemilik memilih bucket privat `produk-berkas`. Selain itu,
  gangguan Supabase kini dijawab 503 dan tidak lagi diperlakukan sebagai penolakan. Lihat
  bagian "Penyimpanan HTML" dan "Gangguan bukan penolakan".

## Maksud

Siklusku adalah app edukasi siklus haid untuk anak perempuan 8–18 tahun dan orang tuanya.
Isinya roda siklus, catatan haid, kuis mitos/fakta, tas siaga, dan tanda bahaya. Bentuknya
satu berkas HTML (PWA) kiriman pemilik. Catatan haid tersimpan hanya di perangkat
(`localStorage`).

Siklusku hanya bisa dibuka oleh pengguna yang sudah login **dan** membeli produk yang
ditentukan klien. Produk itu berisi ebook/video yang diisi lewat panel produk yang sudah
ada, ditambah tautan ke Siklusku.

## Tujuan

1. `GET /siklusku` menyajikan app hanya kepada dua kelompok:
   - **klien** yang `punya_siklusku()` bernilai true, artinya punya akses aktif yang belum
     dicabut, belum kedaluwarsa, dan **termasuk Siklusku** (revisi 4);
   - **admin dan owner**, supaya bisa memeriksa isinya tanpa membeli.
2. Pengunjung lain diarahkan ke halaman produk publik `/produk/<slug>`. Bila produk itu tidak
   tayang atau tidak ditemukan, arahnya ke `/produk`.
   - Pengunjung yang **belum login** sekalian dititipi cookie `padma_lanjut=/siklusku`,
     sehingga sesudah login mereka kembali ke Siklusku.
3. Di `/passport/produk/<slug>` untuk produk Siklusku, pemilik aktif melihat tombol
   **Buka Siklusku**.
4. **Masa berlaku habis** diperlakukan sama seperti ebook/video: app tertutup dan pengguna
   diarahkan ke halaman produk untuk memperpanjang. Catatan haid tetap tersimpan di HP dan
   muncul kembali begitu akses diperpanjang. Begitu server menolak saat pengguna online,
   salinan app di HP ikut dihapus, sehingga app juga tidak bisa dibuka saat offline.
5. App bisa dipasang ke layar utama, lalu terbuka saat offline bagi pemilik yang pernah
   membukanya saat online.
6. Semua path di `siklusku.padmawellnessid.com` dialihkan ke
   `https://padmawellnessid.com/siklusku`.
7. Halaman Siklusku tidak membuat satu pun permintaan ke pihak ketiga. Font di-host sendiri.

## Bukan tujuan

- Sinkron catatan haid ke server.
- Mengubah isi edukasi, kalimat, angka, atau aturan tanda bahaya.
- Kolom DB, jenis materi, atau UI admin baru untuk menandai produk. Produk dibuat lewat panel
  yang sudah ada, dan penandanya disimpan di env (lihat Pendekatan).
- Tombol Siklusku di halaman produk publik. Pemilik di sana sudah melihat tautan ke Passport.
- Tautan Siklusku di navigasi atau landing situs.

## Anti-tujuan

- **Gerbang bisa dilewati.** Berkas HTML app tidak boleh tersedia di `public/`, karena
  `/siklusku/index.html` akan terbuka bagi siapa pun tanpa melewati gerbang. Berkas itu
  juga **tidak boleh ada di git** dalam commit mana pun, karena repo ini publik.
- **Gerbang gagal terbuka.** Bila env produk kosong atau tidak berbentuk UUID, **tidak ada
  klien** yang lolos. Hanya admin dan owner yang tetap bisa masuk.
- **Origin berubah di kemudian hari.** Catatan pengguna terikat ke origin. Origin dikunci di
  `https://padmawellnessid.com`, path `/siklusku`.

## Batasan

- Kunci `localStorage` tidak boleh berubah: `siklusku-v3`, `siklusku-kit`, `siklusku-banner`,
  `siklusku-marks`, `siklusku-menarke`.
- `localStorage` berada di origin yang sama dengan app utama. App utama tidak boleh membaca
  kunci `siklusku-*`.
- Rilis mengikuti alur `development` → `main` → deploy Vercel.
- Produk Siklusku harus sudah ada di panel dan **aktif** sebelum rilis. Owner yang mengatur
  harga dan masa berlakunya. Klien yang mengisi ebook/videonya.
- `punya_produk` hanya di-grant ke `authenticated`, jadi hanya dipanggil bila ada pengguna.

## Pendekatan

**Tempat app** (dipilih pemilik pada revisi 1):

| # | Pendekatan | Keputusan |
|---|---|---|
| 1 | Path `/siklusku` di app Next.js utama, ditambah subdomain sebagai pengalih | **Dipilih.** Login PADMA sudah berlaku di origin ini, dan pemeriksaan akses dilakukan di server. |
| 2 | Subdomain sungguhan yang dilayani app utama | Ditolak. Butuh cookie login lintas subdomain, sehingga aturan cookie seluruh app produksi harus diubah. |
| 3 | Situs statis di proyek Vercel terpisah | Ditolak. Gerbangnya hanya bisa dipasang di sisi peramban dan mudah dilewati. |

**Penanda produk Siklusku.** Ini keputusan saya, dan pemilik menyetujuinya bersama alur di
atas.

| # | Pendekatan | Keputusan |
|---|---|---|
| a | Env server `SIKLUSKU_PRODUK_ID` berisi UUID produk | Dipilih di revisi 2, **diganti di revisi 4**. Pemilik ingin admin bisa menambahkan Siklusku ke beberapa produk. |
| b | Kolom `digital_products.sertakan_siklusku` yang bisa dicentang di panel | **Dipilih di revisi 4**, dengan status yang dibekukan saat beli. |
| c | Jenis materi baru "Siklusku" di dalam bab | Ditunda. Mengubah enum `material_kind`, UI admin, dan penampil materi. |

## Rancangan

### Berkas

| Berkas | Isi |
|---|---|
| Objek `siklusku/siklusku.html` di bucket privat `produk-berkas` | HTML app, **tidak pernah di git**. Isinya kiriman pemilik dengan empat perubahan: rujukan manifest/ikon/SW dipindah ke `/siklusku/…`; Google Fonts diganti `@font-face` lokal; SW didaftarkan dengan `register('/siklusku/sw.js',{scope:'/siklusku'})`, dan pendaftaran ini juga berjalan di `localhost` supaya bisa diperiksa saat pengembangan. |
| `web/.siklusku/siklusku.html` (gitignored) | Salinan kerja lokal dari objek di atas. |
| `web/scripts/siklusku-unggah.ts` (`npm run siklusku:unggah`) | Memeriksa berkas dengan `periksaHtmlSiklusku`, lalu mengunggahnya ke bucket. Tanpa `--ya`, skrip hanya memeriksa. |
| `web/src/lib/siklusku/periksa-html.ts` | Pemeriksa murni. Menolak origin pihak ketiga (termasuk `//host`), rujukan `/siklusku/…` yang tidak ada, aset di akar situs, serta pendaftaran SW atau manifest yang salah. |
| `web/src/lib/siklusku/isi-app.ts` | Pemuat dari bucket: memo per instans dengan umur 5 menit. Galat tidak di-memo, dan isi lama dipakai bila penyegaran gagal. |
| `web/src/app/siklusku/route.ts` | `GET` sebagai gerbang (di bawah). |
| `web/src/lib/siklusku/akses.ts` | Fungsi murni untuk keputusan gerbang dan klasifikasi galat auth, supaya bisa diuji tanpa basis data. |
| `web/public/siklusku/` | Manifest, `sw.js`, ikon, dan font. Semuanya publik karena bukan isi berbayar. |

### Gerbang `GET /siklusku`

0. **Gangguan bukan penolakan.** Semua kondisi berikut dijawab `503` dengan `no-store` dan
   `Retry-After`, tidak pernah dengan redirect:
   - `auth.getUser()` gagal karena gangguan (`galatAuthAdalahGangguan`: galat jaringan, 5xx,
     atau jawaban tanpa status);
   - galat saat membaca profil;
   - galat RPC `punya_siklusku`;
   - galat saat mengunduh HTML dari bucket.

   SW menghapus salinan offline hanya saat menerima redirect. Karena itu gangguan yang
   diperlakukan sebagai penolakan akan menghapus app pembeli. Tidak ada yang lolos tanpa
   jawaban "ya" dari basis data, jadi gerbang tetap gagal tertutup.
1. `auth.getUser()` dipanggil langsung, karena `penggunaSaatIni()` membuang galatnya. Bila
   ada pengguna, peran diambil dari `profiles` (`maybeSingle`; profil yang tidak ada
   dianggap klien). Admin atau owner langsung **buka**.
2. Klien dengan `punya_siklusku()` true → **buka** (revisi 4).
3. Selain itu **tolak**:
   - lewat `createPublikSupabase()`, ambil slug produk yang `aktif` dan `sertakan_siklusku`,
     diurutkan `urutan`;
   - tepat satu → redirect 307 ke `/produk/<slug>`; nol atau lebih dari satu → redirect ke
     `/produk`;
   - bila tidak ada pengguna, respons juga menulis cookie
     `padma_lanjut=/siklusku; Path=/; Max-Age=3600; SameSite=Lax`, sama dengan
     `titipTujuanDiPeramban`.
4. Respons **buka** berupa HTML dari `ambilHtmlSiklusku()` (bucket privat) dengan header
   `Content-Type: text/html; charset=utf-8` dan `Cache-Control: private, no-store`.

### Kembali sesudah login

`tujuanProdukAman()` di `src/lib/auth/tujuan-produk.ts` menerima string `/siklusku` yang
persis sama, sebagai pola ketiga. Ini diperlukan karena `/setelah-masuk` hanya
memulangkan klien ke tujuan yang lolos fungsi itu.

### Tombol di Passport

Di `src/app/passport/produk/[slug]/page.tsx`, bila `pemilik` dan akses pembeli atas produk
itu `dengan_siklusku` (revisi 4: dari baris akses miliknya, bukan dari setelan produk saat
ini), tampilkan kartu berisi `<a href="/siklusku">Buka Siklusku</a>`. Dipakai `<a>` biasa, bukan `next/link`, karena `/siklusku` adalah route
handler yang memulangkan dokumen utuh.

### PWA

- **Manifest** (`/siklusku/manifest.webmanifest`):
  - `id` `/siklusku`, `start_url` `/siklusku`, `scope` **`/`**, `display` `standalone`;
  - `theme_color` `#143D30`, `background_color` `#F7F2E7`;
  - ikon 192, 512, dan maskable 512.

  Scope `/` adalah keputusan saya. Di iPhone, app layar utama punya cookie sendiri, jadi
  login harus terjadi **di dalam** app. Halaman di luar scope dibuka iOS di jendela terpisah
  yang loginnya tidak terbawa masuk ke app. Akibatnya di Android: tautan
  `padmawellnessid.com` yang diketuk dari WhatsApp atau email bisa terbuka di jendela app
  Siklusku yang terpasang. Semuanya tetap berfungsi, hanya bingkainya yang berbeda.
- **SW** (`/siklusku/sw.js`, scope `/siklusku`, cache `siklusku-v1`):
  - **install:** pra-cache manifest, ikon, dan font. Ambil juga `/siklusku` dengan
    `redirect: 'manual'`, dan simpan hanya bila status 200. Lalu `skipWaiting`.
  - **activate:** hapus cache `siklusku-*` versi lain, lalu `clients.claim`.
  - **navigasi ke `/siklusku`:** pakai network-first.
    - 200 → simpan dengan kunci tetap `/siklusku`.
    - Redirect (`opaqueredirect`) → **hapus** `/siklusku` dari cache, lalu teruskan redirect
      itu. Inilah yang menutup akses offline sesudah akses berakhir.
    - Galat jaringan dan 5xx (gangguan) jatuh ke cache tanpa menghapusnya. Respons
      penolakan tidak pernah jatuh ke cache.
  - **aset lain di bawah `/siklusku/`:** pakai cache-first.

### `web/next.config.ts`

- `headers`: tambahkan `Service-Worker-Allowed: /siklusku` pada `/siklusku/sw.js`.
  **Jebakan:** Next mengalihkan `/siklusku/` ke `/siklusku`, padahal scope bawaan SW di
  `/siklusku/sw.js` adalah `/siklusku/`. Scope itu tidak mencakup `/siklusku`.
- `redirects`: `has` host `siklusku.padmawellnessid.com`, source `/:path*` →
  `https://padmawellnessid.com/siklusku`, `permanent: false`.
- Tanpa `outputFileTracingIncludes`. HTML tidak lagi dibaca dari berkas lokal (revisi 3).

### `web/src/proxy.ts`

`matcher` hanya melewati aset `siklusku/…` lewat lookahead negatif. `/siklusku` sendiri tetap
melewati proxy seperti rute lain, supaya sesi Supabase disegarkan dengan cara yang sama.
`/siklusku` **tidak** dimasukkan ke `PROTECTED_PREFIXES`, karena tujuan tolaknya halaman
produk, bukan `/masuk`.

### Env

Revisi 4: `SIKLUSKU_PRODUK_ID` **dihapus** dari kode, `.env.example`, dan README.

### Addon per produk (revisi 4)

Admin dan owner mencentang **"Sertakan Siklusku"** di form produk
(`digital_products.sertakan_siklusku boolean not null default false`). Pembeli mendapat
Siklusku dari **akses**-nya, bukan dari setelan produk saat ini. Statusnya **dibekukan
saat beli**, seperti harga dan masa berlaku. Pemilik memilih ini supaya mencabut centang
tidak mencabut apa yang sudah dibayar pembeli.

**Aturan pembekuan** (pembekuan memakai trigger, sehingga fungsi checkout dan penerbitan
akses tidak perlu didefinisikan ulang):
- **Checkout:** `order_items.dengan_siklusku_beku` diisi dari `sertakan_siklusku` produk saat
  baris item produk digital lahir. Nilainya selalu diturunkan dari produk, tidak pernah
  diterima dari pemanggil.
- **Akses (`digital_entitlements.dengan_siklusku`):**
  - Sumber nilai:
    - bila `sumber = 'beli'` dan `pesanan_id` terisi → dari `dengan_siklusku_beku` item pesanan
      itu untuk produk yang sama;
    - selain itu (gratis, pemberian admin) → dari `sertakan_siklusku` produk saat itu.
  - Kapan nilai dipakai:
    - akses lahir → nilai di atas;
    - akses diterbitkan ulang (`diberikan_pada` berubah, yaitu pembelian ulang atau
      pengambilan ulang sesudah kedaluwarsa) → nilai di atas, **mengikuti setelan terbaru**;
    - akses yang masih aktif ditautkan ke pesanan baru (cabang 2a `terbitkan_akses_item`) →
      `lama OR baru`, **tidak pernah turun**;
    - perubahan lain (mis. `dicabut_pada`) → tidak berubah.
- Mencentang atau mencabut centang produk **tidak mengubah** akses yang sudah ada, ke arah
  mana pun.

**Gerbang:** `punya_siklusku()`, `security definer`, hanya di-grant ke `authenticated`.
Bernilai true bila klien pemanggil punya akses `dengan_siklusku` yang belum dicabut dan
belum kedaluwarsa, dari produk mana pun.

**Lencana:** halaman produk publik `/produk/<slug>` menampilkan **"Termasuk Siklusku"** bila
`sertakan_siklusku` produk itu bernilai true. Lencana ini mengikuti setelan saat ini, karena
yang dilihat calon pembeli adalah apa yang akan dibekukan bila ia membeli sekarang.

**Produk gratis** boleh dicentang. Itu memberi Siklusku kepada siapa pun yang mengambilnya
(promo). Ini kemampuan yang disadari pemilik.

**Urutan rilis:** migrasi revisi 4 harus berjalan di produksi **sebelum** kode ini di-deploy.
Migrasi duluan aman, karena kode lama tetap jalan di atas skema baru. Urutan terbalik (dari
tinjauan akhir) merusak **lebih dari Siklusku**, karena katalog publik dan loader admin
membaca `sertakan_siklusku`:
- `next build` kemungkinan gagal saat merender `/produk`, dan itu kasus terbaik;
- bila build tetap lolos, `/produk` dan `/produk/<slug>` galat untuk semua pengunjung,
  ambil gratis gagal, dan panel produk admin galat;
- `/siklusku` menjawab 503.

Obatnya: jalankan migrasinya.

### Revisi 5 (26 Nov)

**Kenapa:** pemilik membuka "Pembelian Saya" sebagai Ananda di dev dan tidak menemukan Siklusku
di mana pun. Penyebabnya dua: tombol "Buka Siklusku" hanya ada di halaman detail produk, dan
pembelian lama dibekukan tanpa Siklusku. Revisi 4 tidak punya jalan bagi pembeli lama.
Pemilik memilih mempertahankan aturan pembekuan, tapi menambah tombol admin yang dipakai secara
sadar.

1. **"Pembelian Saya"** (`/passport/produk`): bila `punya_siklusku()` bernilai true, tampilkan
   kartu **Siklusku** di atas daftar produk, berisi `<a href="/siklusku">Buka Siklusku</a>`.
2. **Kartu katalog** (`/produk`): lencana **"Termasuk Siklusku"** bila `sertakanSiklusku`,
   mengikuti setelan saat ini, sama seperti halaman produk.
3. **Pembeli yang aksesnya habis:** saat ditolak di `/siklusku`, klien yang pernah punya akses
   `dengan_siklusku` (tidak dicabut) atas produk yang masih tayang **dan masih dicentang**
   diarahkan ke halaman produk itu untuk memperpanjang. Produk yang centangnya dicabut
   dilewati, karena membelinya ulang membekukan `false` (temuan tinjauan akhir). Bila ada beberapa, dipilih yang `diberikan_pada`-nya paling baru. Bila tidak
   ada, berlaku aturan revisi 4.
4. **Tombol admin "Berikan Siklusku ke pembeli aktif"** di kartu **Pembeli** halaman
   `/admin/produk/<id>`:
   - Tampil hanya bila produk itu `sertakan_siklusku`. Teksnya menyebut jumlah pembeli aktif yang
     belum punya Siklusku, dan ada konfirmasi sebelum dijalankan.
   - Memanggil RPC `berikan_siklusku_pembeli_aktif(p_product_id uuid) returns integer`
     (`security definer`):
     - hanya admin dan owner (`user_role()`); selain itu galat `42501`;
     - produk harus `sertakan_siklusku = true`; selain itu galat `P0001`;
     - mengisi `dengan_siklusku = true` pada akses produk itu yang belum dicabut, belum
       kedaluwarsa, dan belum `dengan_siklusku`;
     - memulangkan jumlah baris yang berubah.
   - Trigger `bekukan_siklusku_akses` menerima nilai `dengan_siklusku` apa adanya **hanya**
     bila penanda transaksi `padma.siklusku_manual = 'on'` terpasang. Penanda itu hanya dipasang
     RPC ini, dengan `set_config(…, true)` yang berlaku sebatas transaksi. Klien memang tidak
     punya hak tulis ke tabel ini.
   - Tabel pembeli di halaman itu mendapat kolom **Siklusku** (✓ / —).
   - Tidak ada tombol cabut massal. Pencabutan akses pembeli sudah ada.
5. **Uji pembekuan diperketat**, mengikuti lima butir peninjau:
   - cabang "perubahan lain tetap" diuji dengan kasus yang membedakan;
   - 2b dibedakan antara membaca item dan membaca produk;
   - 2a memeriksa bahwa penautan benar-benar terjadi;
   - kasus `false` pada `punya_siklusku` memeriksa dulu bahwa barisnya `true`;
   - ditambah kasus akses milik klien lain.

**Migrasi:** `20261126100000_siklusku_berikan_pembeli.sql`. Di produksi, migrasi ini didorong
**bersama** migrasi addon dalam satu langkah, sebelum kode di-deploy.

## Langkah manusia (tidak bisa dari repo)

0. **HTML.** Unggah `web/.siklusku/siklusku.html` ke setiap proyek Supabase yang dipakai (dev
   untuk preview, produksi untuk rilis) lewat `npm run siklusku:unggah -- … --ya`, dengan URL
   dan service role proyek itu sebagai env proses. Selama objeknya belum ada, yang lolos
   gerbang menerima 503.
1. **Migrasi revisi 4 di produksi, SEBELUM deploy kode.** Ikuti prosedur rilis 19 Nov:
   backup, dry-run, lalu push dari folder sementara.
2. **Produk.** Di `/admin/produk`, centang **"Sertakan Siklusku"** pada produk yang dipilih
   klien. Pastikan produk itu aktif dan berisi ebook/video. Owner mengatur harga dan masa
   berlakunya.
3. Sesudah ter-deploy di `main`, buka Vercel → Domains dan tambahkan
   `siklusku.padmawellnessid.com` tanpa redirect Vercel. Pasang CNAME `siklusku` ke nilai yang
   ditampilkan Vercel, lalu tunggu sertifikat terbit.
4. **Cek produksi:**
   - belum login → `/siklusku` mendarat di halaman produk;
   - akun pembeli → app terbuka;
   - tombol di Passport tampil;
   - subdomain dialihkan ke `/siklusku`.

## Batas yang diketahui (disampaikan ke pengguna)

- Di iPhone, app layar utama punya login sendiri, jadi pengguna masuk sekali lagi di dalamnya
  memakai **email dan sandi**. Login Google kemungkinan gagal di sana karena dibuka di luar
  app oleh iOS.
- App yang terpasang tetap terbuka saat offline sampai server menolaknya sekali saat online.

## Uji (tingkat dipangkas)

- **`web/tests/siklusku-akses.test.ts`** (murni): `putuskanAksesSiklusku`,
  `tujuanTolakSiklusku`, dan `galatAuthAdalahGangguan`. Admin dan owner tetap lolos tanpa
  akses.
- **`web/tests/siklusku-addon-db.test.ts`** (revisi 4, basis data, dijalankan di instans
  Supabase tersendiri): mengunci aturan pembekuan, `punya_siklusku`, dan pembacaan kolom
  oleh sesi klien sendiri (bukan service role, yang buta terhadap RLS).
- **`web/tests/siklusku-periksa-html.test.ts`** (murni): pemeriksa HTML diuji dengan
  potongan buatan. Ada satu uji tambahan atas salinan kerja lokal bila ada di mesin itu.
  Pemeriksa yang sama menolak HTML asli kiriman klien dengan delapan pelanggaran.
- **`web/tests/siklusku-isi-app.test.ts`** (murni): memo berumur, galat tidak di-memo, dan
  isi lama dipakai saat penyegaran gagal.
- **`web/tests/siklusku.test.ts`** (murni):
  - HTML tidak ada di `public/`;
  - header `Service-Worker-Allowed` bernilai `/siklusku`;
  - ikon sesuai deklarasinya di manifest;
  - setiap berkas pra-cache ada;
  - konfigurasi `next.config` lengkap;
  - `matcher` proxy melewati aset tapi tetap memproses `/siklusku`.
- **`web/tests/tujuan-produk.test.ts`**: menerima `/siklusku`, dan menolak `/siklusku/x`,
  `/sikluskux`, serta `/siklusku?x=1`.
- Wajib: `npx tsc --noEmit` dan `eslint` atas berkas yang disentuh.
- **Manual:** respons `curl` untuk pengunjung yang belum login, lalu peramban dengan akun
  pembeli, akun bukan pembeli, dan admin. Keduanya mencakup instal, offline, dan penutupan
  offline sesudah akses dicabut.
