# Siklusku di `padmawellnessid.com/siklusku` — khusus pembeli produk tertentu

Tanggal: 23 November 2026.
Status: revisi 3 — disetujui. Gerbang login + pembelian berlaku sejak rilis.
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
   - **klien** yang `punya_produk(<produk Siklusku>)` bernilai true, artinya punya akses aktif
     yang belum dicabut dan belum kedaluwarsa;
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
| a | Env server `SIKLUSKU_PRODUK_ID` berisi UUID produk | **Dipilih.** Produknya tunggal dan sudah pasti, dan tidak perlu migrasi. ID dipakai, bukan slug, karena slug bisa diubah admin dari panel. |
| b | Kolom `digital_products.membuka_siklusku` yang bisa dicentang di panel | Ditunda. Butuh migrasi dan UI admin, padahal belum ada kebutuhan lebih dari satu produk. |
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
   - galat RPC `punya_produk`;
   - galat saat mengunduh HTML dari bucket.

   SW menghapus salinan offline hanya saat menerima redirect. Karena itu gangguan yang
   diperlakukan sebagai penolakan akan menghapus app pembeli. Tidak ada yang lolos tanpa
   jawaban "ya" dari basis data, jadi gerbang tetap gagal tertutup.
1. `auth.getUser()` dipanggil langsung, karena `penggunaSaatIni()` membuang galatnya. Bila
   ada pengguna, peran diambil dari `profiles` (`maybeSingle`; profil yang tidak ada
   dianggap klien). Admin atau owner langsung **buka**.
2. Klien dengan `idProdukSiklusku()` sah dan `punya_produk(id)` true → **buka**.
3. Selain itu **tolak**:
   - ambil `slug, aktif` produk lewat `createPublikSupabase()`;
   - produk aktif → redirect 307 ke `/produk/<slug>`; produk tidak aktif atau tidak ada →
     redirect ke `/produk`;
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

Di `src/app/passport/produk/[slug]/page.tsx`, bila `pemilik` dan
`produk.id === idProdukSiklusku()`, tampilkan kartu berisi `<a href="/siklusku">Buka
Siklusku</a>`. Dipakai `<a>` biasa, bukan `next/link`, karena `/siklusku` adalah route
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

`SIKLUSKU_PRODUK_ID` hanya dibaca di server. Tambahkan ke `web/.env.example` beserta
komentarnya.

## Langkah manusia (tidak bisa dari repo)

0. **HTML.** Unggah `web/.siklusku/siklusku.html` ke setiap proyek Supabase yang dipakai (dev
   untuk preview, produksi untuk rilis) lewat `npm run siklusku:unggah -- … --ya`, dengan URL
   dan service role proyek itu sebagai env proses. Selama objeknya belum ada, yang lolos
   gerbang menerima 503.
1. **Produk.** Buat atau pastikan produk Siklusku ada di `/admin/produk`, berstatus aktif, dan
   berisi ebook/video. Owner mengatur harga dan masa berlakunya. Salin UUID-nya dari URL
   `/admin/produk/<id>`.
2. **Vercel → Environment Variables.** Isi `SIKLUSKU_PRODUK_ID` = UUID itu untuk Production,
   dan juga untuk Preview bila dipakai, lalu redeploy.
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

- **`web/tests/siklusku-akses.test.ts`** (murni): `idProdukSiklusku`,
  `putuskanAksesSiklusku`, dan `tujuanTolakSiklusku`. Ini mencakup kegagalan yang tidak
  terlihat saat diklik: env kosong atau salah bentuk menutup semua klien, sementara admin dan
  owner tetap lolos.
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
