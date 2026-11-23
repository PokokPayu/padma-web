# Siklusku di `padmawellnessid.com/siklusku` — rancangan singkat

Tanggal: 23 November 2026 · Status: menunggu persetujuan pemilik repo

## Maksud

Siklusku adalah app edukasi siklus haid untuk anak perempuan 8–18 tahun dan orang tuanya.
Isinya roda siklus, catatan haid, kuis mitos/fakta, tas siaga, dan tanda bahaya. Bentuknya
satu berkas HTML (PWA) kiriman pemilik. Catatan haid tersimpan hanya di perangkat
(`localStorage`).

- **Tahap ini:** gratis, publik, tanpa login.
- **Tahap berikutnya (tidak dikerjakan di sini):** perlu login dan membeli produk tertentu.
  Pembeli mendapat ebook/video beserta tautan ke Siklusku.

## Tujuan

1. `https://padmawellnessid.com/siklusku` menyajikan app kiriman pemilik.
2. App bisa dipasang ke layar utama: Android lewat "Instal aplikasi", iPhone lewat "Tambahkan
   ke Layar Utama". Setelah kunjungan pertama, app tetap terbuka saat offline.
3. Semua path di `siklusku.padmawellnessid.com` dialihkan ke `https://padmawellnessid.com/siklusku`.
   Alamat ini berfungsi sebagai tautan pendek untuk Instagram.
4. Janji privasi di app ("tidak dikirim ke PADMA atau pihak mana pun") benar secara harfiah.
   App tidak membuat satu pun permintaan ke pihak ketiga, termasuk ke Google Fonts.

## Bukan tujuan

- Login, gerbang produk, dan sinkron catatan ke server.
- Mengubah isi edukasi, kalimat, angka, atau aturan tanda bahaya.
- Menambah tautan Siklusku di navigasi atau landing situs utama.

## Anti-tujuan

- **Origin berubah di kemudian hari.** Catatan pengguna terikat ke origin, sehingga mengganti
  alamat sama dengan menghilangkan catatan semua pengguna lama. Origin dikunci di
  `https://padmawellnessid.com` dengan path `/siklusku`, dan tahap login nanti wajib memakai
  alamat yang sama.
- **Siklusku dan app utama saling bergantung.** Siklusku tidak boleh ikut memuat layout,
  analytics, atau sesi app utama. Sebaliknya, app utama tidak boleh membaca kunci
  `siklusku-*`.

## Batasan

- Kunci `localStorage` yang sudah dipakai berkas kiriman tidak boleh diganti: `siklusku-v3`,
  `siklusku-kit`, `siklusku-banner`, dan kunci migrasi lama `siklusku-marks` /
  `siklusku-menarke`.
- Siklusku berbagi origin dengan app utama, jadi `localStorage` keduanya berada di wadah yang
  sama. Ini harga yang sengaja dibayar supaya gerbang login nanti cukup berupa pengecekan
  server.
- Rilis mengikuti alur app utama: `development` → `main` → deploy Vercel.

## Pendekatan

| # | Pendekatan | Keputusan |
|---|---|---|
| 1 | Path `/siklusku` di app Next.js utama, ditambah subdomain sebagai pengalih | **Dipilih pemilik.** Gerbang nanti cukup pengecekan server memakai `punya_produk(id)`. Login sudah berlaku di origin ini, dan origin tidak perlu dipindah. |
| 2 | Subdomain sungguhan yang dilayani app utama | Ditolak. Gerbang nanti butuh cookie login lintas subdomain, sehingga aturan cookie seluruh app produksi yang sudah memproses pembayaran harus diubah. |
| 3 | Situs statis di proyek Vercel terpisah | Ditolak. Gerbang hanya bisa dipasang di sisi peramban dan mudah dilewati, sedangkan memindahkannya nanti menghilangkan catatan pengguna. |

## Rancangan

### Berkas di `web/public/siklusku/`

- **`index.html`** berasal dari berkas kiriman pemilik. Commit pertama menyimpannya **apa
  adanya** supaya git menyimpan aslinya. Commit berikutnya hanya mengubah hal berikut:
  - rujukan `/manifest.webmanifest`, `/favicon.png`, `/apple-touch-icon.png`, dan `/sw.js`
    dipindah ke bawah `/siklusku/`;
  - `<link>` beserta `preconnect` Google Fonts diganti `@font-face` lokal;
  - `register('/siklusku/sw.js', { scope: '/siklusku' })`.
- **`manifest.webmanifest`** berisi `name` "Siklusku · PADMA Wellness", `short_name`
  "Siklusku", `start_url` `/siklusku`, `scope` `/siklusku`, `display` `standalone`,
  `theme_color` `#143D30`, `background_color` `#F7F2E7`, serta ikon 192 dan 512. Ikon 512
  disertai satu varian `maskable`.
- **`sw.js`** memakai cache bernama versi.
  - HTML memakai strategi *network-first* yang jatuh ke cache, supaya perubahan langsung
    sampai.
  - Font dan ikon memakai strategi *cache-first*.
  - Hanya menangani GET same-origin di bawah `/siklusku`.
  - Saat aktivasi, cache versi lama dihapus.
- **Ikon** (`favicon.png`, `apple-touch-icon.png` 180, `icon-192.png`, `icon-512.png`,
  `icon-maskable-512.png`) digambar dari cincin siklus di sampul: empat busur warna fase di atas
  hijau tua `#143D30`. *Ini keputusan saya.*
- **Font** berupa woff2 subset latin yang di-host sendiri. Lisensi kedua font OFL, dan berkas
  lisensinya ikut disimpan.
  - Bricolage Grotesque 500/700/800 (sumbu `opsz`).
  - Atkinson Hyperlegible 400/700 tegak dan miring. Gaya miring wajib karena teks Inggris
    (`.en`) ditulis miring.

### `web/next.config.ts`

- **Rewrite** `/siklusku` → `/siklusku/index.html`.
- **Header** `Service-Worker-Allowed: /siklusku` pada `/siklusku/sw.js`.
  - **Jebakan:** halaman berada di `/siklusku` tanpa garis miring, karena Next mengalihkan
    `/siklusku/` ke `/siklusku`. Scope bawaan SW di `/siklusku/sw.js` adalah `/siklusku/`, dan
    scope itu tidak mencakup `/siklusku`. Tanpa header ini, halaman tidak pernah dikendalikan
    SW, tidak bisa dibuka offline, dan Chrome tidak menawarkan instal. Kegagalan ini hanya
    terlihat di DevTools.
- **Redirect** dengan `has: [{ type: 'host', value: 'siklusku.padmawellnessid.com' }]`, source
  `/:path*`, tujuan `https://padmawellnessid.com/siklusku`, `permanent: false`. Redirect
  sementara dipilih supaya tujuannya bisa diubah tanpa tertahan cache peramban. *Ini keputusan
  saya.*

### `web/src/proxy.ts`

Path `/siklusku` dikeluarkan dari `matcher`. Siklusku tidak butuh sesi, dan dengan begitu
ketersediaannya tidak bergantung pada Supabase Auth. *Ini keputusan saya.* Tahap gerbang nanti
memasukkannya kembali.

### Langkah manusia (tidak bisa dari repo)

Kerjakan setelah perubahan ini ter-deploy di `main`:

1. Buka Vercel → proyek PADMA → Settings → Domains, lalu tambahkan
   `siklusku.padmawellnessid.com`. **Jangan** pasang redirect di Vercel, karena pengalihan
   sudah ditangani app.
2. Di pengelola DNS domain, pasang CNAME `siklusku` ke nilai yang ditampilkan Vercel.
3. Tunggu sertifikat terbit, lalu buka `https://siklusku.padmawellnessid.com` dan pastikan
   halamannya berpindah ke `/siklusku`.

## Uji

Ada tiga tingkat:

- **Penuh:** cakupan tingkat dipangkas, ditambah uji struktur ikon dan cache SW.
- **Dipangkas (saran):** satu berkas uji murni `web/tests/siklusku.test.ts` yang menguji hal
  yang tidak terlihat saat diklik manual:
  - `index.html` tidak memuat origin pihak ketiga, kecuali tautan footer ke Instagram dan situs
    PADMA. Font Google yang tersisa tetap tampak benar di layar, sehingga pelanggaran privasi
    ini tidak terdeteksi secara visual.
  - `next.config` memuat rewrite, header `Service-Worker-Allowed`, dan redirect host.
  - `start_url` dan `scope` di manifest berada di dalam scope SW.
- **Nol uji baru.**

Apa pun tingkatnya, `npx tsc --noEmit` dan `npm run lint` tetap wajib dijalankan.

**Cek manual:**

- `curl` lokal untuk `/siklusku`, `/siklusku/`, dan redirect host (`-H 'Host: siklusku.padmawellnessid.com'`).
- Chrome DevTools → Application: manifest terbaca tanpa galat dan SW aktif; halaman tetap
  terbuka setelah dimuat ulang dalam keadaan offline.
- iPhone: Tambahkan ke Layar Utama, lalu pastikan ikon dan judulnya benar.

## Catatan untuk tahap gerbang (tidak dikerjakan sekarang)

- Siklusku menjadi satu produk di katalog, dan halaman produknya di `/passport/produk/[slug]`
  menampilkan tautan ke `/siklusku`.
- Gerbang dijalankan di server untuk `/siklusku`:
  - pengunjung yang belum login diarahkan ke `/masuk?lanjut=/siklusku`;
  - pengunjung yang sudah login tapi `punya_produk(<id>)` bernilai false diarahkan ke halaman
    produk.
- Pertanyaan yang harus dijawab saat itu:
  - SW yang menyimpan HTML membuat app tetap terbuka offline setelah masa berlaku habis.
    Apakah itu diterima?
  - Di iPhone, app layar utama punya cookie sendiri, sehingga pembeli perlu login sekali lagi
    di dalam app terpasang.
  - Bagaimana dengan pengguna tahap gratis? Catatan mereka tetap ada karena origin-nya sama,
    tetapi mereka akan terkena gerbang. Apakah mereka mendapat akses gratis?

## Diserahkan ke pembangun

Hal-hal berikut diputuskan pembangun: urutan commit setelah commit "asli apa adanya", ukuran
piksel ikon favicon, nama cache SW, dan cara mengambil berkas font. Syaratnya, berkas font
berasal dari rilis resmi kedua font tersebut.
