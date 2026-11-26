# PADMA — Website v1

Homecare promil & perawatan perempuan. Spec: `../docs/superpowers/specs/2026-08-26-padma-v1-design.md`.

## Menjalankan (development)

Prasyarat: Node >= 20, Docker Desktop.

```bash
npm install
npx supabase start          # catat anon key & service_role key
cp .env.example .env.local  # isi tiga nilai Supabase dari keluaran di atas
npx supabase db reset       # migration + seed master data
npm run seed:users          # user demo 3 peran (untuk `npm run dev`; `npm test` seed sendiri)
npm run dev
```

`.env.local` juga punya empat nilai `R2_*` (bucket video privat Cloudflare R2,
lihat spec §12) yang BUKAN dari `supabase start` — isi dari dashboard
Cloudflare bila mengerjakan rantai video. Tanpanya, panel admin & reader video
tetap jalan sampai unggah/tonton video PERTAMA dicoba, lalu gagal dengan
galat yang tercatat di log server (bukan lagi senyap total).

### Bila `npx supabase db reset` gagal

Kegagalan di langkah ini hampir selalu berasal dari **stack Docker lokal**, bukan
dari isi repo — Docker daemon tersendat, tarikan image gagal, atau container
stack tertinggal di keadaan basi sesudah update CLI/Docker. Gejalanya berupa CLI
berhenti dengan `LegacyDbSetupError` (gagal menyiapkan container database) atau
`LegacyRestartServicesError` (gagal merestart storage/auth/realtime/pooler di
akhir reset).

Pemulihannya: bangun ulang stack lokal, lalu reset lagi.

```bash
npm run db:recover   # = npx supabase stop && npx supabase start && npx supabase db reset
```

Padanan manualnya, bila ingin melihat tiap langkah:

```bash
npx supabase stop && npx supabase start
npx supabase db reset
```

Sesudah itu lanjutkan dari `npm run seed:users` seperti biasa. Reset **tidak**
menghapus berkas migration atau `.env.local`, jadi aman diulang.

Akun demo (password semua `padma-dev-123`):
- owner@padma.test → /owner
- admin@padma.test → /admin
- ananda@padma.test → /passport (klien yang sudah diaktifkan)

Klien `Rina Hapsari` sengaja **belum** diaktifkan — ia bahan uji alur penautan.
`npm run seed:users` menjamin dua hal sekaligus untuknya: barisnya belum
bertuan, **dan** tidak ada akun auth yang sudah membuktikan alamat
`rina@padma.test` miliknya (akun sisa dari run test sebelumnya dihapus). Sejak
pendaftaran mandiri hidup, syarat kedua itu bagian dari fixture-nya — tanpa ia,
sebuah akun sisa yang terkonfirmasi akan menautkan barisnya pada login pertama.

**Ada DUA jalur penautan yang sah, dan keduanya menuntut bukti** (spec 8 Sep
2026, K1/K14). Yang tidak pernah cukup, dulu maupun sekarang, adalah email yang
sekadar *cocok* — itulah celah yang pernah membocorkan rekam medis (lihat spec
bagian 7 dan kepala `src/lib/auth/link-client.ts`):

1. **Tautan undangan sekali-pakai.** Di produksi dikirim admin via WhatsApp.
   Untuk dev, `npm run seed:users` mencetak tautannya:

   ```
   http://localhost:3000/aktivasi?token=undangan-dev-rina-...
   ```

   Buka tautan itu, lalu masuk sebagai `rina@padma.test` — barulah `/passport`
   menampilkan datanya.

2. **Email yang sudah terbukti.** Daftar sendiri di `/daftar` dengan email yang
   sama seperti yang terdaftar di PADMA, lalu **buka tautan konfirmasinya**
   (di dev, kotak surat lokal Mailpit: <http://localhost:54324>). Sesudah
   `email_confirmed_at` terisi, baris klien beremail sama ikut tertaut. Jalur
   ini sah **semata-mata** karena `[auth.email] enable_confirmations = true` di
   `supabase/config.toml`; mematikannya menghidupkan celah lama utuh seperti
   semula, dan `tests/konfirmasi-email-wajib.test.ts` memerahkan `npm test`
   bila ia berubah.

Masuk tanpa salah satu dari keduanya tidak membuka data siapa pun: email yang
belum dikonfirmasi berakhir di `/periksa-email`, dan akun yang tidak berhak atas
baris klien mana pun berakhir di `/akun-belum-terhubung`.

## Rute

PADMA v1 lengkap: **84 rute** (59 halaman + 25 route handler), tanpa satu pun
halaman placeholder. Tabel di bawah dijaga `tests/inventaris-rute.test.ts` —
rute baru yang lupa didaftarkan, dan baris yang menyebut rute yang sudah dihapus,
sama-sama membuat `npm test` MERAH.

| Rute | Akses | Isi |
|---|---|---|
| `/` | Publik | Landing: hero, 5 lini layanan (dari DB), cara kerja, seksi produk digital (maks. 4), teaser passport, pembanding |
| `/skrining` | Publik | Wizard skrining keselamatan; hasil dinilai server, disimpan via `POST /api/skrining` |
| `/masuk` | Publik | Login email+password & Google |
| `/layanan` | Publik | Situs publik: layanan per fase & format (Learn/Live/Home), tanpa harga |
| `/tentang` | Publik | Situs publik: cerita founder, filosofi, batas layanan non-klinis |
| `/digital-passport` | Publik | Situs publik: penjelasan Digital Passport Journey |
| `/artikel` | Publik | Daftar artikel edukasi yang terbit (dikelola di `/admin/artikel`) |
| `/artikel/[slug]` | Publik | Satu artikel; markdown diurai `lib/artikel/urai.ts` menjadi elemen React, tanpa HTML mentah |
| `/testimoni` | Publik | Video testimoni keluarga yang terbit — hanya yang berizin (CHECK `testimonials_terbit_berizin`) |
| `/syarat-ketentuan` | Publik | Syarat & Ketentuan — DRAF teknis, wajib review hukum sebelum rilis (spec 2026-10-06); tabel pembatalan disalin utuh dari kebijakan klien. Tidak di menu header, ditautkan footer |
| `/kebijakan-privasi` | Publik | Kebijakan Privasi (UU PDP) — data yang dikumpulkan, pemroses pihak ketiga, hak klien; WA kontak dari pengaturan. Tidak menyebut backup |
| `/daftar` | Publik | Pendaftaran mandiri: nama, email, WhatsApp, sandi & Google — fase TIDAK ditanyakan, datang dari skrining |
| `/lupa-sandi` | Publik | Kirim tautan pemulihan sandi; balasan SELALU sama entah emailnya terdaftar atau tidak (K6) |
| `/produk` | Publik | Etalase produk digital: kartu bersampul, badge jenis & unduhan, harga dengan coret |
| `/produk/[slug]` | Publik | Halaman satu produk digital: deskripsi, pratinjau, harga, tombol ambil/beli, kebijakan tanpa pengembalian |
| `/atur-sandi` | Publik (via tautan pemulihan) | Atur kata sandi baru sesudah `/auth/callback`; panjang minimum `PANJANG_SANDI_MIN` |
| `/passport` | Klien | Beranda passport: sampul, grid stempel paket, sesi berikutnya, pencapaian |
| `/passport/sesi/[id]` | Klien | Detail satu kunjungan: jadwal, bidan, tempat, catatan & rekomendasi bidan dengan ruang penuh |
| `/passport/sesi` | Klien | Riwayat sesi; tiap kartu menaut ke detail kunjungannya |
| `/passport/materi` | Klien | Daftar materi panduan; terkunci sampai layanan terkait dijalani |
| `/passport/materi/[id]` | Klien | Reader e-book/video berwatermark identitas, tanpa unduhan |
| `/passport/bayar/[id]` | Klien | Satu tagihan sesi: rincian dari angka beku pesanan, sisa waktu, dan tombol Bayar (DOKU). Juga halaman kembali DOKU: menjalankan Lapis 1b, tidak membaca parameter apa pun dari DOKU. Baris warisan QRIS hanya mendapat kalimat §7, tanpa QRIS dan tanpa unggah |
| `/passport/bayar` | Klien | Daftar tagihan: tagihan sesi dari pengajuan (tombol Bayar DOKU) menaut ke halamannya sendiri; tagihan jalur 2 + klaim "saya sudah bayar", QRIS terlipat |
| `/passport/ajukan` | Klien | Ajukan jadwal: varian, tanggal, JAM, alamat — selalu berstatus `diminta`. Tanpa skrining hijau yang belum terpakai: ajakan skrining, bukan formulir |
| `/passport/ajukan/terkirim` | Klien | Konfirmasi sesudah pengajuan jadwal terkirim |
| `/passport/sertifikat/[serviceId]` | Klien | Sertifikat klien untuk satu layanan, dipilih menurut sesi `selesai` terbaru |
| `/passport/profil` | Klien | Identitas akun, read-only; perubahan data lewat admin |
| `/passport/skrining` | Klien | Skrining keselamatan dari dalam Passport — wizard yang sama dengan corong publik, `client_id` terisi sejak awal |
| `/passport/produk` | Klien | Pembelian saya: produk digital yang dimiliki, pintu ke pemutar/pembaca/unduhan |
| `/passport/produk/[slug]` | Klien | Daftar isi produk (bab & materi) milik pembeli; pratinjau bagi yang belum memiliki |
| `/passport/produk/[slug]/[materiId]` | Klien | Penampil satu materi (video/PDF) plus tombol unduh bila diizinkan; pemilik aktif atau materi pratinjau |
| `/passport/keranjang` | Klien | Keranjang produk digital (P2): daftar, total, bayar sekali lewat halaman bayar DOKU (peramban dialihkan ke URL-nya), batal pesanan terbuka |
| `/admin` | Admin, Owner | Dashboard antrean: skrining baru, permintaan jadwal, klaim pembayaran, klien belum aktif |
| `/admin/skrining` | Admin, Owner | Inbox skrining: verifikasi jawaban, ubah tindak lanjut, konversi menjadi klien |
| `/admin/klien` | Admin, Owner | Daftar klien: cari (nama & PADMA ID), saring aktivasi/paket, paginasi; baris menaut ke detail |
| `/admin/klien/baru` | Admin, Owner | Formulir klien baru (PADMA ID otomatis) — halaman tersendiri, bukan formulir di header daftar |
| `/admin/klien/[id]` | Admin, Owner | Detail klien, ubah data operasional, terbitkan tautan aktivasi + pesan WhatsApp, riwayat sesi bertaut ke detail sesi |
| `/admin/sesi` | Admin, Owner | Antrean permintaan (cari bidan → tetapkan bidan → konfirmasi), jadwalkan sesi, tandai selesai + catatan bidan |
| `/admin/sesi/[id]` | Admin, Owner | Detail satu sesi: skrining penopang (kode, hasil, jawaban berbendera), jadwal, bidan, jenjang, tindakan |
| `/admin/penilaian` | Admin, Owner | Penilaian sesi: dua angka TERPISAH (sesi & bidan), saringan bintang ≤ 3, komentar klien sebagai teks biasa |
| `/admin/mitra` | Admin, Owner | Daftar mitra/bidan, tambah/ubah, aktif–nonaktif |
| `/admin/bayar` | Admin, Owner | Verifikasi klaim pembayaran (tanpa nominal); tandai lunas / tolak klaim |
| `/admin/pesanan` | Admin, Owner | Rekonsiliasi pesanan DOKU: blok "Butuh perhatian" (bertanda tinjauan, atau uang sudah masuk tapi akses belum tercatat terbit) dan "Terbuka"; satu-satunya layar admin yang menampilkan nominal PESANAN (yang ditagih vs yang diterima) — keputusan pemilik repo, dijaga `tests/admin-pesanan.test.tsx` |
| `/admin/penjualan` | Admin, Owner | Daftar nota penjualan produk digital, satu baris per produk; cari (kode, PADMA ID, nama klien, judul produk), saring periode, total hanya dari nota lunas yang tidak dikembalikan; BACA SAJA |
| `/admin/layanan` | Admin, Owner | Daftar layanan datar: cari, saring ketersediaan, paginasi; baris menaut ke detail |
| `/admin/layanan/[id]` | Admin, Owner | Detail layanan: data, varian, paket, dan materi terkait (bacaan) |
| `/admin/materi` | Admin, Owner | Daftar materi datar: cari, saring aktif/tipe/kelengkapan isi, paginasi; baris menaut ke detail |
| `/admin/materi/[id]` | Admin, Owner | Detail materi: metadata, isi (e-book/video), layanan tertaut, penugasan per klien |
| `/admin/produk` | Admin, Owner | Master produk digital: daftar, cari, saring jenis/tayang/kelengkapan isi; harga TAMPIL tapi tidak bisa disunting admin |
| `/admin/produk/baru` | Admin, Owner | Formulir produk digital baru; lahir nonaktif sampai berkasnya terunggah |
| `/admin/produk/[id]` | Admin, Owner | Detail produk digital: metadata, unggah isi (video/PDF), saklar tayang, daftar pembeli |
| `/admin/artikel` | Admin, Owner | Daftar artikel + buat draf baru |
| `/admin/artikel/[id]` | Admin, Owner | Editor markdown dengan pratinjau langsung; simpan, terbitkan, tarik, hapus |
| `/admin/testimoni` | Admin, Owner | Daftar testimoni + buat draf baru |
| `/admin/testimoni/[id]` | Admin, Owner | Data testimoni, unggah video ke R2, konfirmasi izin keluarga, terbit/tarik, hapus |
| `/admin/pengaturan` | Admin, Owner | Nomor WhatsApp & teks publik; kunci terbatas registri `app_setting_keys` |
| `/owner` | Owner | Beranda pemilik: sesi selesai, honor yang jatuh tempo Sabtu, margin pekan berjalan |
| `/owner/rekap` | Owner | Rekap honor per mitra per pekan Senin–Minggu (tarif pada tanggal sesi) + tanda bayar |
| `/owner/penjualan` | Owner | Rekap penjualan produk digital per bulan kalender Jakarta: omzet, rincian per produk, grafik 12 bulan; pesanan ditahan/bayar-lewat-tenggat/dikembalikan dicatat terpisah dan tidak ikut dijumlahkan |
| `/owner/tarif` | Owner | Rate card berriwayat: tarif baru = BARIS BARU, tarif lama tidak pernah berubah |
| `/owner/tarif/[variantId]` | Owner | Detail satu varian layanan: tarif ditetapkan di sini + seluruh riwayat tarifnya terbaca |
| `/owner/produk` | Owner | Harga produk digital berriwayat: harga baru = BARIS BARU; harga coret opsional; harga 0 = gratis |
| `/owner/transport` | Owner | Rate card transport per jenjang jarak (berriwayat) + tarif khusus per sesi >20 km |
| `/akun-belum-terhubung` | Publik | Jalan buntu jujur: akun sah yang rekam kliennya tidak bisa ditentukan tanpa tim PADMA (alamat email sudah dimiliki akun lain, atau token undangan gagal dan tak ada baris beremail sama) — sebabnya sengaja tidak dibedakan di layar |
| `/persetujuan` | Klien | Gerbang persetujuan S&K + Kebijakan Privasi versi berlaku (`VERSI_DOKUMEN`). Dituju layout `/passport` dan checkout (403 `perlu_persetujuan`); dicatat ke `persetujuan_akun` jalur `gerbang`; selalu ada tombol Keluar |
| `/periksa-email` | Publik | Menunggu konfirmasi email + kirim ulang tautan; konfirmasi inilah satu-satunya alasan penautan lewat email menjadi sah (K1) |

Rute non-halaman (route handler) — bagian permukaan serang yang sama, jadi
didaftarkan di sini juga, bukan hanya halaman yang punya tampilan:

| Rute | Akses | Isi |
|---|---|---|
| `/aktivasi` | Publik | GET tautan undangan: token dipindahkan dari URL ke cookie httpOnly berumur 1 jam, lalu diarahkan ke login — token tidak pernah ikut ke riwayat browser/Referer |
| `/setelah-masuk` | Terautentikasi | GET penyalur pasca-login menurut peran: owner → `/owner`, admin → `/admin`, klien → gerbang `pastikanKlien` (sudah tertaut → token undangan → email terbukti → baris klien baru) lalu `/passport`, `/periksa-email`, atau `/akun-belum-terhubung` |
| `/auth/callback` | Publik | GET callback OAuth Google & tautan pemulihan sandi: menukar `code` menjadi sesi, lalu meneruskan ke tujuan `next` — dibatasi daftar putih `tujuanAman` (K6), bukan dipakai mentah |
| `/auth/keluar` | Terautentikasi | POST logout (form, bukan tautan) lalu kembali ke `/masuk` |
| `/api/bukti/[permintaan]` | Admin, Owner | GET bukti bayar. Bucket tanpa policy, jadi ini SATU-SATUNYA pintunya; `requireRole` di baris pertama, respons `private, no-store` |
| `/api/pesanan/checkout` | Klien | POST membuat pesanan lalu menerbitkan tautan bayar DOKU: rute menjawab dengan URL halaman bayar DOKU dan peramban mengalihkan ke sana (`window.location.assign`). Rute TIPIS: RPC `buat_pesanan` dipanggil dengan SESI PEMANGGIL, tidak pernah service role — `client_id` dipilih dari `auth.uid()` di dalam RPC, harga dibekukan di sana, dan pesanan terbuka kedua ditolak unique parsial |
| `/api/pesanan/sesi/[permintaan]/bayar` | Klien | POST menerbitkan atau memakai ulang tautan bayar DOKU untuk tagihan sesi milik pemanggil. Badan tidak dibaca: kepemilikan, angka beku, dan "uang sudah masuk" dibaca lewat RPC `tagihan_sesi_saya` dengan sesi pemanggil; 409 bila tidak ada pesanan terbuka atau uang sudah masuk, 403 tanpa persetujuan S&K |
| `/api/pesanan/[id]/batal` | Klien | POST pembatalan mandiri pesanan sendiri yang masih `menunggu_bayar`. Ada karena satu klien hanya boleh punya satu pesanan terbuka: tanpanya, berubah pikiran soal produk berarti menunggu 24 jam |
| `/api/pesanan/[id]/periksa-ulang` | Admin, Owner | POST menanyakan Check Status DOKU untuk satu pesanan lalu menjalankan jawabannya lewat `terapkan_notifikasi_gateway` (service role). Vonisnya datang dari DOKU, tidak pernah dari badan permintaan |
| `/api/pesanan/[id]/terbitkan-akses` | Admin, Owner | POST menerbitkan ulang akses untuk pesanan **lunas** yang aksesnya tidak pernah terbit; memanggil `terbitkan_akses_item` per item, bukan penyalur — aturan "penyalur hanya dari transisi" tetap utuh |
| `/api/pesanan/[id]/putuskan` | Admin, Owner | POST putusan staf atas pesanan `ditahan`: `lunas` atau `dibatalkan`. RPC dengan sesi pemanggil, bergerbang `user_role()`, nama pemutus ikut tercatat di jejak |
| `/api/pesanan/[id]/tutup-tinjauan` | Admin, Owner | POST mengosongkan penanda tinjauan tanpa menyentuh status; MENOLAK baris `ditahan` — yang itu menuntut putusan, bukan penutupan |
| `/api/pembayaran/doku` | Mesin | POST notifikasi DOKU. Berlapis: batas 16 KB body → `DOKU_CLIENT_ID`/`DOKU_SECRET_KEY` terpasang (kosong = 503) → skema Zod non-strict + empat header wajib → bentuk `invoice_number` → HMAC-SHA256 waktu-tetap atas byte badan mentah (tanpa cek selisih jam) → normalisasi nominal → sidik → RPC `terapkan_notifikasi_gateway` dalam SATU transaksi. DOKU hanya mengirim ulang 3× dalam 12 jam; Lapis 1b/3 penyelamat sesungguhnya |
| `/api/skrining/akun` | Klien | POST skrining dari dalam Passport dengan **service role**; `client_id` diambil dari SESI, tidak pernah dari body. Pembatas berkunci `client_id`, terpisah dari ember anonim |
| `/api/skrining` | Publik | POST penyimpanan skrining dengan **service role** — `anon` tidak punya hak tabel pada `screenings`. Berlapis: rate limit → batas 16 KB body → skema Zod → penyaringan id soal → CHECK ukuran di DB |
| `/api/geocode` | Admin/Owner | POST alamat → koordinat untuk pemilih lokasi di peta panel staf. Ada supaya geocoding tetap di SERVER: `lib/transport/geocode.ts` memasang `server-only`, browser tidak bisa menyetel `User-Agent` yang dituntut Nominatim, dan cache serta jeda 1 permintaan/detik hidup di sisi server. Hasilnya hanya menggeser peta — tidak ada apa pun yang tersimpan dari rute ini |
| `/api/materi/[id]/halaman/[n]` | Klien | GET satu halaman e-book sebagai `image/webp` berwatermark identitas pembaca; hak diputuskan RLS lewat sesi klien SEBELUM service role menyentuh bucket privat `materi-halaman`; tidak berhak → 404 (bukan 401/403) |
| `/api/testimoni/[id]/video` | Publik | GET mengalihkan (302) ke presigned GET R2 yang segar untuk video testimoni; hak diputuskan query ber-RLS (anon: hanya yang terbit, staf: juga draf). URL tidak dirender ke HTML karena /testimoni di-cache dan presigned URL bisa kedaluwarsa lebih dulu |
| `/api/materi/[id]/video` | Klien | GET presigned URL berumur pendek untuk satu video di bucket privat R2; hak diputuskan query ber-RLS memakai sesi klien SEBELUM presigned URL diterbitkan, urutan yang mengikat karena membaliknya berarti menerbitkan tautan unduhan sebelum tahu siapa yang meminta; tidak berhak → 403. URL-nya tidak pernah dirender ke HTML — komponen `<video>` di halaman lahir tanpa `src`, lalu klien mengambilnya sesudah hidup |
| `/api/sertifikat/[sesi]` | Klien | GET berkas sertifikat; kepemilikan sesi diputuskan RLS lewat sesi klien SEBELUM bucket privat `sertifikat` (tanpa policy storage.objects) disentuh service role |
| `/api/produk/materi/[id]/video` | Pemilik aktif / pratinjau | Alih ke presigned R2 untuk satu materi video; tanpa hak menerima 404 |
| `/api/produk/materi/[id]/halaman/[n]` | Pemilik aktif / pratinjau | Satu halaman PDF materi, ber-watermark identitas pembaca |
| `/api/produk/materi/[id]/unduh` | Pemilik aktif | Unduhan bertanda tangan 15 menit; PDF dicap nama + email pembeli sekali, lalu disimpan |
| `/api/cron/pesanan` | Mesin | POST penyapu Lapis 3, dua antrean dalam satu panggilan: (1) pesanan **terbuka** yang paling lama tidak diperiksa — sebelum menutupnya sebagai kedaluwarsa, percobaan lamanya ikut ditanyakan; (2) pesanan **yang kita tutup** (`dibatalkan`) yang pernah bertautan DOKU, setiap percobaannya kecuali percobaan pelunas dan percobaan yang SUCCESS-nya sudah tercatat, selama tautannya hidup dan sekali lagi sesudah tautan pasti mati (lalu ditandai `rekonsiliasi_tutup_pada`). Jawabannya dijalankan lewat jalur yang sama dengan webhook; uang di pesanan tertutup menjadi `lunas_setelah_tutup` + tinjauan. Durasi dibatasi tenggat dinding-jam (≈165 s terburuk, `maxDuration` 240). Dijaga `CRON_SECRET`, fail-closed. **Belum terjadwal:** `.github/workflows/rekonsiliasi-pesanan.yml` sudah ada tetapi blok `schedule`-nya lahir dikomentari — ia akan dipanggil tiap 15 menit begitu dihidupkan sebagai langkah terakhir go-live pembayaran (sesudah deploy + `CRON_SECRET` terpasang di GitHub Secrets dan Vercel). Sampai saat itu hanya bisa dijalankan manual lewat `workflow_dispatch`. GitHub Actions, bukan Vercel Cron (paket Hobby hanya mengizinkan cron harian) |

Tidak ada satu pun nominal uang di rute `/admin/*` maupun `/passport/*`:
`service_rates` menjawab admin dengan HTTP 200 + `[]` (kosong senyap, bukan
error), dan panel admin tidak punya medan harga/honor mana pun. Sejak Plan 5,
pagar itu punya bukti di lapisan render juga — `npm run test:e2e:owner` memindai
HTML sembilan rute `/admin/**` dan enam rute `/passport/**` terhadap SELURUH
nominal rate card, dengan kontrol positif di `/owner/tarif` supaya "nol nominal"
tidak pernah hijau palsu karena pemindainya rusak.

Integritas tabel uang ditegakkan basis data, bukan hanya server action (migration
`20260830150000_pengerasan_tabel_uang`): `service_rates` dan `honor_marks`
bersifat **append-only** bagi peran API — tarif hanya boleh maju, nilainya wajib
wajar, `week_start` wajib Senin, `ditandai_oleh`/`dibayar_pada` direbut dari
payload, dan setiap UPDATE ditolak `42501`. Alasannya: pemegang JWT owner selalu
bisa memanggil PostgREST langsung dan melewati seluruh validator TypeScript.

Catatan keamanan: `anon` tidak punya hak tabel pada `screenings` — penyimpanan
skrining publik WAJIB lewat route handler dengan service role.

## Test

```bash
npm test
```

Tidak butuh langkah manual apa pun. `npm test` boleh dijalankan **langsung**
sesudah `npx supabase db reset`: `globalSetup` vitest (`tests/global-setup.ts`)
memanggil `seedUsers()` dari `scripts/seed-users.ts` sekali di awal run,
sehingga user demo selalu ada sebelum test pertama login. Seed-nya idempoten
(± 0,5 detik) — urutannya dijaga konfigurasi, bukan prosa di README.

`npm run seed:users` tetap ada untuk menyiapkan data demo bagi `npm run dev`.

Test yang menjaga keamanan:

- `tests/rls-firewall.test.ts` — membuktikan admin/klien tidak bisa menyentuh
  tabel uang (`service_rates`, `honor_marks`).
- `tests/penautan-undangan.test.ts` — mereproduksi eksploit "self-signup dengan
  email klien" dan membuktikan kegagalannya sampai lapisan data (penyerang
  membaca 0 baris `clients`/`sessions`), plus aturan token undangan: salah,
  kedaluwarsa, sudah dipakai, dan email tidak cocok semuanya ditolak.
- `tests/penautan-kolom-terkunci.test.ts` — menutup jalur penautan terakhir yang
  masih melewati token: PATCH langsung `clients.user_id`/`linked_at` dengan JWT
  **admin/owner** (bukan service role). Vektor itu melewati seluruh gerbang
  token — termasuk "email harus cocok" — sehingga admin bisa mengikat akun
  ber-email asing ke baris klien mana pun dan membocorkan rekam medisnya tanpa
  jejak di `client_invites`. Kini ditolak DATABASE (42501) lewat trigger
  `trg_guard_client_link`, dibuktikan juga lewat koneksi SQL langsung sebagai
  peran `authenticated`. Kolom itu hanya boleh ditulis service role, yaitu
  `linkClientByInvite()`.
- `tests/passport-keamanan.test.ts`, `tests/passport-materi.test.ts`,
  `tests/passport-bayar-ajukan.test.ts`, `tests/passport-profil.test.ts` —
  pagar Digital Care Passport: klien tidak punya jalur UPDATE ke `sessions`,
  `client_packages`, `booking_requests`, maupun `clients` (semua perubahan lewat
  server action bernilai tujuan hardcoded), materi terkunci tidak mengirim isi
  bab/URL video, dan halaman profil tetap read-only. Ingat: PostgREST menjawab
  200 + `[]` untuk UPDATE yang tertahan RLS, jadi test wajib membaca ulang
  nilainya dengan service role — bukan menyimpulkan dari status HTTP.
- `tests/struktur-rls.test.ts` — invarian struktural: TIDAK ADA tabel `public`
  tanpa row level security, dan satu-satunya tabel ber-RLS tanpa policy adalah
  `client_invites` (sengaja terkunci mati — token undangan tersimpan sebagai
  SHA-256 dan tidak boleh terbaca peran API mana pun). Tabel baru lahir TANPA
  RLS dan `authenticated` mendapat SELECT/INSERT/UPDATE secara default;
  kelalaian itu dulu lolos seluruh suite karena tidak ada yang menjaganya.
- `tests/inventaris-rute.test.ts` — tabel rute README dicocokkan dua arah
  dengan `src/app`. Rute yang tidak terdaftar adalah rute yang luput dari audit
  permukaan serang — persis nasib `/aktivasi` (penukar token undangan) dan
  `/api/skrining` (penulis ber-service-role) sebelum test ini ada. Sekaligus
  menjaga skrip E2E tetap terangkai ke `test:e2e:semua`: skrip yang ada tetapi
  tidak terangkai adalah skrip yang tidak pernah dijalankan siapa pun.
- `tests/access-matrix-layouts.test.ts` — membaca sumber tiap layout
  terproteksi dan menegaskan daftar peran `requireRole([...])` persis sesuai
  matriks: `/admin` → `["admin","owner"]`, `/owner` → `["owner"]`,
  `/passport` → `["klien"]`. Mengubah daftar peran di layout mana pun membuat
  `npm test` MERAH. (`tests/require-role.test.ts` hanya menguji fungsinya
  dengan argumen mock, jadi tidak menangkap salah tulis di layout.)

### E2E (opsional, di luar `npm test`)

```bash
npm run dev               # terminal lain
npm run test:e2e:semua    # seluruh skrip di bawah, berurutan
```

- `npm run test:e2e` — matriks akses peran lewat browser sungguhan (Playwright).
  Skenario 5-nya menguji penautan akun klien dari KEDUA sisinya: penyamar yang
  mendaftar sendiri dengan menebak alamat email seorang klien tertahan tanpa
  sesi, sementara pemilik sah — lewat email terkonfirmasi maupun lewat tautan
  undangan — masuk ke Passport-nya. Tanpa paruh kedua, "tidak melihat data"
  bisa berarti tembok yang menolak semua orang.
- `npm run test:e2e:daftar` — pendaftaran mandiri utuh: formulir `/daftar` →
  `/periksa-email` → **tautan konfirmasi diambil dari kotak surat lokal**
  (Mailpit, <http://localhost:54324>) dan dibuka di browser yang sama →
  `/passport`. Termasuk paruh negatifnya pada akun yang sama: sebelum tautan itu
  dibuka, tidak ada baris klien yang lahir dan Passport tidak terbuka. Skenario
  keduanya jalur K14 — klien yang datanya sudah dibuat admin mendaftar sendiri
  dan tertaut ke barisnya yang SUDAH ADA, bukan mendapat baris kedua. Akun &
  baris yang dibuatnya dihapus lagi di akhir run, jadi aman diulang.
- `npm run test:e2e:funnel` — funnel calon klien: landing (katalog dari DB) →
  wizard skrining → hasil tersimpan → muncul di inbox admin. Termasuk pagar
  keselamatan: demam pada fase **kehamilan** wajib memicu merah-urgent + blok
  darurat **119**, dan kode skrining tidak boleh bocor ke URL. Skrip ini
  membaca teks yang benar-benar terlihat (`innerText`), bukan `textContent` —
  `textContent` ikut memungut payload RSC di dalam `<script>` sehingga
  pemeriksaan "119" bisa lolos palsu. Entri uji yang dibuatnya dihapus lagi di
  akhir run (lewat service role), jadi aman diulang.
- `npm run test:e2e:passport` — Digital Care Passport klien: sampul & progres
  6/8 sesi, nama bidan (bukti view `partner_publik` terbaca), catatan bidan yang
  baru muncul sesudah kartunya diketuk, gating materi (isi bab & URL video tidak
  pernah ikut ke halaman daftar; materi terkunci tetap ditolak meski URL-nya
  diketik langsung), watermark reader tanpa aksi unduh, klaim bayar yang hanya
  bisa `belum → menunggu_verifikasi`, permintaan jadwal yang selalu `menunggu`,
  dan bottom bar 390px tanpa scroll horizontal. Status bayar & permintaan jadwal
  yang disentuhnya dikembalikan ke keadaan seed di awal DAN di akhir run, jadi
  aman diulang.
- `npm run test:e2e:admin` — rantai operasional klinik dalam SATU alur: admin
  masuk → membuat klien baru (PADMA ID otomatis, status "Belum aktif") →
  menerbitkan tautan aktivasi → klien membuka tautan itu di browser lain, masuk,
  dan mendarat di `/passport` (barisnya berubah menjadi "Aktif" di panel admin)
  → admin menjadwalkan sesi lalu menandainya selesai dengan catatan &
  rekomendasi bidan → klien membaca catatan itu di `/passport/sesi` dan badge
  pertamanya terbit. Tiap potongan sudah punya test unit; yang hanya bisa
  dibuktikan di sini adalah SAMBUNGANNYA. Seluruh data ujinya beremail
  `e2e-admin-<timestamp>@padma.test` dan dihapus lewat service role di awal DAN
  di akhir run (baris klien dulu, baru akun auth — `clients.user_id` menunjuk
  `auth.users` tanpa `on delete`), jadi aman diulang dan tidak menggeser
  hitungan yang di-assert `npm test`.
- `npm run test:e2e:pelengkap` — rantai UANG & KONTEN yang lahir di Plan 3B:
  klien menekan "Saya sudah bayar" → badge "Klaim pembayaran" di `/admin`
  menyala dan kartunya DIKLIK menuju `/admin/bayar` → admin menandai lunas →
  klien melihat "Lunas" di passport-nya; lalu nomor WhatsApp, alamat, & jam
  operasional diubah di `/admin/pengaturan` dan diperiksa merambat ke `/skrining`
  (halaman statis penuh — tanpa `revalidatePath("/skrining")` wizardnya memakai
  nomor lama sampai deploy berikutnya) serta ke footer landing; terakhir sebuah
  materi dinonaktifkan dan babnya dibaca **lewat REST langsung**, bukan sekadar
  dicek hilang dari layar. Yang hanya bisa dibuktikan di sini:
  `jejak_status_bayar.peran_aktor` berbunyi `admin` dengan `aktor_id` akun yang
  benar-benar menekan tombolnya — bukan `service_role`/NULL, yaitu bukti yang
  tidak menyebut siapa pun. Fixture-nya sengaja memuat satu paket berisi sesi,
  supaya ketiadaan "tagihan hantu" (sesi anggota paket yang punya baris tagihan
  sendiri) benar-benar diuji, dan supaya angka badge dibandingkan dengan jumlah
  baris yang benar-benar bisa diverifikasi. Data ujinya berpenanda
  `e2e-pelengkap-` / `E2E-PLKP`; `app_settings` dikembalikan persis dan baris
  `jejak_status_bayar` dihapus manual (tabel itu sengaja tanpa FK sehingga tidak
  ikut cascade — jejak yatim pernah menumpuk lintas run).
- `npm run test:e2e:owner` — panel OWNER, satu-satunya layar yang menampilkan
  nominal: `/owner` menampilkan ringkasan pekan → `/owner/rekap` mengelompokkan
  honor per mitra per pekan dengan tarif **pada tanggal sesi** → `/owner/tarif`
  menetapkan tarif baru sebagai **baris baru** (baris lama diperiksa utuh lewat
  service role) → rekap pekan yang sudah lewat dibuktikan **tidak bergeser** →
  "Tandai dibayar" melahirkan satu `honor_marks` ber-`week_start` Senin dan
  ber-`ditandai_oleh` uid OWNER, lalu tombolnya lenyap dan tandanya bertahan
  sesudah muat ulang (tidak ada jalur pembatalan) → owner mengklik jalan pulang
  ke `/admin`. Ditutup pemindaian money firewall di lapisan render: admin
  ditolak di `/owner`, dan HTML sembilan rute `/admin/**` + enam rute
  `/passport/**` tidak memuat satu pun nominal rate card — dengan **kontrol
  positif** yang menuntut nominal yang sama TERBACA di `/owner/tarif`, karena
  assertion "nol nominal" yang selectornya rusak akan hijau tanpa menguji apa
  pun. Sesi fixture-nya sengaja ditaruh di pekan LALU: kalau di pekan berjalan,
  pembuktian "rekap lama tidak bergeser" akan merah setiap hari Senin. Data
  ujinya berpenanda `e2e-owner-` / `E2E-OWNR` dan dibersihkan lewat service role
  di awal DAN di akhir run.

Catatan untuk keenam skrip: klik beruntun pada wizard/kartu harus menunggu
render berikutnya (mis. `Pertanyaan N dari`). Tombol jawaban adalah simpul DOM
yang sama di semua pertanyaan, sehingga dua klik di frame yang sama memakai
`indeks` lama — satu jawaban tertelan dan skenarionya merah secara acak.

## Deploy

Runbook lengkap beserta alasan tiap keputusan ada di
`docs/superpowers/specs/2026-09-07-padma-deploy-produksi-design.md` (direvisi
8 September 2026). Ringkasannya di sini supaya urutannya tidak perlu diingat.

Domain produksi: **`padmawellnessid.com`**. Vercel dengan **root directory
`web/`** — akar repo tidak berisi `package.json`. Fungsi di region `sin1`,
Supabase di Singapore.

**Fase 0 — basis data, sebelum menyentuh Vercel**

```bash
npx supabase link --project-ref <ref-proyek-baru>
npx supabase db push          # seluruh migrasi, termasuk penanam `phases`
```

`db push` **tidak** menjalankan `seed.sql`. Itu memang benar untuk katalog —
klien mengisinya sendiri lewat panel — tetapi `phases` bukan katalog melainkan
data acuan yang dirujuk kode, jadi ia ditanam lewat migrasi
`20260908120000_tanam_fase_acuan.sql`. Jangan mengembalikannya ke `seed.sql`.

**Fase 1 — Vercel:** import repo, pasang env produksi (lihat §6 spec), deploy.
§6 ditulis 7 September 2026, sebelum pembayaran ada; env pembayaran
(DOKU) menyusul di Fase 3 di bawah, bukan di sana.

**Fase 2 — sesudah domain tertempel dan sertifikatnya terbit**

1. **SMTP — penghalang rilis.** Tanpa ini tidak seorang pun bisa menyelesaikan
   pendaftaran: konfirmasi email berdiri di jalur utama, dan layanan bawaan
   Supabase hanya cukup untuk mencoba. Resend: verifikasi domain, terbitkan API
   key, isi Supabase → Auth → SMTP Settings (`smtp.resend.com`, port 465, user
   `resend`, sender `noreply@padmawellnessid.com`), lalu naikkan batas
   `email_sent`.
2. Supabase → Auth → URL Configuration: Site URL dan Redirect URLs menunjuk
   **domain final**, bukan URL `.vercel.app`.
3. Google OAuth: origin ke domain, redirect URI ke
   `https://<ref>.supabase.co/auth/v1/callback` — **bukan** ke Vercel.
4. Cloudflare R2: tambahkan domain ke `AllowedOrigins` bucket `padma`.
5. Isi data lewat panel: `nomor_wa`, tarif transport, katalog layanan asli.
   **Jangan** jalankan `npm run seed:users` — itu akun dev bersandi seragam.

**Fase 3 — go-live pembayaran DOKU**

Urutannya mengikat, dan langkah 3 adalah yang paling mudah terlupa justru karena
ia tidak ada di dalam repo: sampai Notification URL terpasang, webhook tidak
pernah menyala sekali pun dan setiap pembayaran hanya terbaca ketika kliennya
kebetulan membuka halamannya lagi (Lapis 1b). Sumbernya spec DOKU §8
(`docs/superpowers/specs/2026-11-12-padma-doku-design.md`).

1. **DOKU:** QRIS berstatus **Active** (K1), Checkout dikonfirmasi tersedia
   (K2), dan jawaban email 12 Nov sudah masuk ke spec atau rencana.
2. **Sandbox:**
   - Daftar akun sandbox [S27] dan pasang kunci **hanya** di `.env.local`.
   - Uji asap ujung-ke-ujung di **deploy preview Vercel**, bukan terowongan
     lokal, karena ngrok dilarang DOKU [S11].
   - Bayar lewat simulator [S29], lalu pastikan webhook mengubah pesanan produk
     **dan** pesanan sesi.
3. **Back Office produksi:**
   - Pasang Notification URL `https://<domain-produksi>/api/pembayaran/doku`
     untuk setiap kelompok channel yang aktif (K3). Tidak ada satu pun langkah
     di repo ini yang bisa menggantikannya.
   - **Matikan Recover Abandoned Cart** [S22].
   - **Jangan** menyalakan notifikasi kedaluwarsa Checkout (K10).
4. **Env Vercel:**
   - Pasang `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`, `DOKU_PRODUKSI=true`,
     `NEXT_PUBLIC_BASIS_URL` (URL tujuan kembali pembeli; tanpanya checkout
     tidak menerbitkan tautan bayar), dan `CRON_SECRET`. Bentuk dan jebakan
     masing-masing ada di `.env.example` — terutama bahwa `DOKU_PRODUKSI` hanya
     memilih produksi bila nilainya `true` PERSIS.
   - Pastikan **tidak ada env Midtrans yang tersisa**.
   - **Fluid Compute tetap menyala.** Ini setelan proyek, bukan kode: kalau
     mati, batas fungsi paket Hobby adalah 60 detik sementara
     `/api/cron/pesanan` menyatakan `maxDuration = 240` — dan akibatnya **build
     GAGAL**, bukan berjalan lebih lambat.
5. **Migrasi** diterapkan dengan sengaja, **bukan `npx supabase db push`** —
   `db push` menjalankan apa pun yang kebetulan belum tercatat pada basis data
   yang sudah memuat data orang sungguhan. Urutannya diputuskan bersama
   migrasi lain yang menunggu di produksi (wewenang `padma-c3`, termasuk ranjau
   `pekan_sabtu_jumat`). Ambil backup produksi dan pastikan ia bisa dipulihkan
   SEBELUM menerapkan apa pun: yang membuktikan backup berhasil adalah
   memulihkannya ke tempat lain, bukan melihat berkasnya ada. Sesudahnya,
   periksa `supabase_migrations.schema_migrations`.
6. **Peralihan** (§7 spec). Dikerjakan admin pada hari rilis. Produksi masih
   menerima unggahan bukti sampai detik deploy, jadi antrean tidak bisa
   dikosongkan lebih dulu. Kode menyediakan jalur warisan yang sempit untuk
   pengajuan `menunggu_bayar` yang **tidak punya satu pun pesanan**:

   | `status_bayar` baris warisan | Sisi admin | Sisi klien (Passport) |
   |---|---|---|
   | `belum` (tagihan QRIS belum dibayar) | "Terbitkan ulang" lewat DOKU | "Tagihan Anda sedang dialihkan ke pembayaran baru; admin akan mengirimkannya." Tanpa QRIS, tanpa unggah |
   | `menunggu_verifikasi` (bukti sudah diunggah) | Penampil bukti + verifikasi lama, khusus baris ini | "Bukti Anda sedang diperiksa admin" |
   | `lunas` (sudah diverifikasi, belum dikonfirmasi) | "Konfirmasi jadwal" lama, khusus baris ini | Seperti sekarang |

   Aturan pendamping:
   - Unggah bukti baru dimatikan sejak rilis, untuk semua baris.
   - "Terbitkan ulang" ditolak bila `status_bayar <> 'belum'`, sehingga klien
     yang sudah membayar QRIS tidak pernah ditagih dua kali.
   - Klien yang sudah mentransfer QRIS tetapi belum mengunggah bukti ditangani
     admin secara manual, di luar aplikasi.
   - Tumpukan tagihan lewat tenggat sejak September (cron tenggat tidak pernah
     dijadwalkan) adalah baris warisan. Admin memutuskannya **satu per satu**:
     terbitkan ulang lewat DOKU bila klien masih ingin, atau batalkan untuk
     melepas skriningnya. **Tidak ada pembatalan massal**; itu keputusan yang
     sama yang membuat cron tenggat dilarang.
   - Jumlah baris warisan diukur dengan query agregat produksi, hanya sesudah
     izin pemilik repo.
   - Tidak ada migrasi data yang membuat pesanan otomatis.
   - Sesudah tidak ada baris warisan di produksi, jalur warisan (tab verifikasi,
     tombol konfirmasi lama, `konfirmasi_permintaan`) dihapus sebagai langkah
     terpisah.

   **Dua baris warisan tanpa jalan keluar di aplikasi.** Keduanya terkunci
   karena predikat "uang sudah masuk" (`uang_sudah_masuk_permintaan`) membaca
   `status_bayar <> 'belum'` sebagai uang yang sudah diterima. Keduanya
   diputuskan satu per satu, dengan persetujuan pemilik repo.

   a. **`menunggu_verifikasi` dengan bukti yang tidak sah** (gambar keliru,
      bukan transfer ke rekening PADMA, nominal tidak ada di mutasi).
      "Batalkan pengajuan" ditolak predikat, dan tidak ada RPC penolak bukti.
      - Admin menghubungi klien dan mencocokkan mutasi rekening. Bila
        transfernya ternyata ada, jalannya biasa: "Verifikasi", lalu
        "Konfirmasi jadwal".
      - Bila transfernya memang tidak ada, admin mencatat keputusannya (id
        pengajuan, siapa, kapan, alasan) dan meminta izin pemilik. Sesudah
        izin itu, **seorang manusia** — bukan skrip, bukan agen — mengubah
        satu baris lewat SQL Editor Supabase produksi. Berkas bukti tidak
        dihapus; ia tetap jadi jejak.

        ```sql
        -- Dijalankan MANUSIA, dengan izin pemilik repo, satu baris per keputusan.
        begin;
        update public.booking_requests b
           set status_bayar = 'belum'
         where b.id = '<id-pengajuan>'
           and b.status = 'menunggu_bayar'
           and b.status_bayar = 'menunggu_verifikasi'
           and not exists (select 1 from public.orders o where o.booking_request_id = b.id);
        -- Harus "UPDATE 1". Bila 0: rollback, lalu periksa barisnya lagi.
        select public.uang_sudah_masuk_permintaan('<id-pengajuan>');  -- harus false
        commit;
        ```
      - Yang diperiksa sesudahnya: predikat di atas `false`, dan `/admin/sesi`
        menampilkan baris itu sebagai warisan `belum`. Admin lalu memilih
        "Terbitkan ulang" lewat DOKU atau "Batalkan pengajuan".

   b. **`lunas` (QRIS sudah diverifikasi) yang bidannya sudah nonaktif.**
      "Konfirmasi jadwal" ditolak ("Bidan sudah tidak aktif"). "Ganti bidan"
      ditolak `guard_masukan_harga_warisan`, karena harga baris warisan
      diturunkan dari bidannya dan klien sudah membayar angka itu. Tidak ada
      jalur aplikasi yang memindahkan bidan sebuah sesi.
      - Pemilik memutuskan lebih dulu apakah bidan lama masih bisa melayani
        kunjungan itu.
      - Admin mengaktifkan bidan lama sementara di `/admin/mitra`, menekan
        "Konfirmasi jadwal" pada baris itu (sesi lahir dari angka yang dibayar
        klien), lalu **segera** menonaktifkannya lagi. Selama jendela itu bidan
        tersebut muncul di daftar pilihan admin, jadi jendelanya dibuat
        sependek mungkin.
      - Bila bidan lama tidak bisa melayani, sesi yang baru lahir dibatalkan
        lewat jenjang C3-a di panel sesi. Kelanjutannya (hak sesi untuk klien
        atau refund manual) diputuskan pemilik.
      - Yang diperiksa sesudahnya: pengajuan berstatus `dikonfirmasi`, ada satu
        baris `sessions` dengan `booking_request_id` pengajuan itu, dan bidan
        lama kembali nonaktif di `/admin/mitra`.
      - Tidak ada SQL di langkah ini. Mengubah `partner_id` baris warisan yang
        beruang memang ditolak untuk semua peran, dan penolakan itu disengaja.
7. **Penjadwal — langkah tangan manusia, dan WAJIB untuk rilis:** pasang
   `CRON_SECRET` yang sama sebagai GitHub Secret, **hidupkan jadwal
   `rekonsiliasi-pesanan.yml`** dengan membuka komentar blok `schedule:` di
   `.github/workflows/rekonsiliasi-pesanan.yml` (baris 22-23), lalu **hapus**
   `it("blok schedule LAHIR DIKOMENTARI")` di
   `tests/pesanan-jadwal-actions.test.ts`. Uji itu memang ada untuk merah pada
   hari ini, dan membiarkannya berarti langkah ini tidak pernah selesai.
   **Sampai jadwal itu hidup, pesanan yang kita tutup tidak punya rekonsiliasi
   sama sekali:** sapuan pesanan tertutup hanya berjalan di Lapis 3 (Lapis 1b
   sengaja tidak menjalankannya), jadi uang yang mendarat pada pesanan
   `dibatalkan` dengan webhook yang hilang — misalnya klien membayar tautan
   lama sesaat sebelum admin menerbitkan ulang — tidak terlihat di mana pun.
   Pesanan terbuka masih tertolong Lapis 1b, tetapi hanya bila kliennya
   kembali membuka halamannya.
8. **Teks hukum:** review hukum selesai (S&K dan Kebijakan Privasi kini
   menyebut DOKU sebagai pemroses pembayaran), dan pemilik memutuskan kenaikan
   `VERSI_DOKUMEN`.
9. **Rotasi kunci:** Secret Key DOKU tidak pernah ditempel di chat, issue, atau
   log. Bila pernah, rotasi di Back Office sebelum go-live.

**Siklusku (`/siklusku` + `siklusku.padmawellnessid.com`)**

Spec: `docs/superpowers/specs/2026-11-23-siklusku-design.md` (revisi 5). App ini
hanya terbuka bagi klien yang punya akses aktif **yang menyertakan Siklusku**,
plus admin dan owner. Admin menambahkan Siklusku ke produk mana pun lewat centang
**"Sertakan Siklusku"** di form produk. Statusnya dibekukan saat beli: mencabut
centang tidak mencabut akses pembeli lama, dan mencentang belakangan tidak memberi
kepada pembeli lama. Produk **gratis** yang dicentang memberi Siklusku gratis
kepada siapa pun yang mengambilnya.

**Pembeli lama dari produk yang baru dicentang** diberi Siklusku lewat tombol
**"Berikan Siklusku ke N pembeli aktif"** di kartu Pembeli halaman
`/admin/produk/<id>`. Tombol ini hanya menyentuh akses yang masih aktif dan dipakai
secara sadar, dengan konfirmasi. Kolom **Siklusku** di tabel itu menunjukkan siapa
yang sudah punya.

**Path `/siklusku` tidak boleh dipindah:** catatan haid pengguna tersimpan
di `localStorage` yang terikat ke origin, jadi alamat baru sama dengan catatan
semua pengguna lama hilang.

**HTML app tidak ada di repo ini, dan tidak boleh di-commit.** Repo ini publik,
sedangkan app-nya berbayar. Salinan kerjanya ada di `web/.siklusku/siklusku.html`
(gitignored), dan yang dibaca route adalah objek `siklusku/siklusku.html` di
bucket privat `produk-berkas`. Mengubah isi app sama dengan mengunggahnya ulang
lewat `npm run siklusku:unggah`. Skrip itu menolak berkas yang memuat origin pihak
ketiga, merujuk aset yang tidak ada, atau salah mendaftarkan SW. Tanpa `--ya`
skrip hanya memeriksa dan menyebut targetnya. Route memakai isi baru paling
lambat 5 menit kemudian.

0. **Unggah HTML** ke setiap proyek Supabase yang dipakai (dev untuk preview,
   produksi untuk rilis):
   `NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service role> npm run siklusku:unggah -- .siklusku/siklusku.html --ya`.
   Bila objek ini belum ada, pembeli dan staf yang lolos gerbang menerima 503.
1. **Migrasi `20261123100000_siklusku_addon` DAN
   `20261126100000_siklusku_berikan_pembeli` di produksi, dalam satu push, SEBELUM
   kode di-deploy.** Ikuti prosedur rilis 19 Nov: backup, dry-run (keduanya harus
   tercantum), lalu push dari folder sementara. Migrasi duluan aman: kode lama tetap
   jalan di atas skema baru, dan semua nilai bawaannya `false`.

   **Urutan terbalik merusak lebih dari Siklusku.** Katalog publik dan loader
   admin kini membaca kolom `sertakan_siklusku`. Tanpa kolom itu:
   - kemungkinan besar `next build` gagal saat merender `/produk` dan deploy
     batal (kasus terbaik);
   - bila build tetap lolos, `/produk` dan `/produk/<slug>` menampilkan halaman
     galat untuk SEMUA pengunjung, ambil produk gratis gagal, panel produk admin
     galat, dan simpan produk ditolak;
   - `/siklusku` menjawab 503 untuk klien.

   Landing tidak terdampak. Bila ini terjadi, jalankan migrasinya; tidak perlu
   rollback kode.
2. **Produk:** di `/admin/produk`, centang **"Sertakan Siklusku"** pada produk
   yang dipilih klien. Pastikan produknya **aktif** dan berisi ebook/video. Harga
   dan masa berlakunya diatur owner. Selama tidak ada produk yang dicentang, tidak
   ada klien yang bisa membuka Siklusku. Admin dan owner tetap bisa, jadi keadaan
   ini **tidak terlihat dari akun staf**.
3. **Sesudah ter-deploy di `main`:** di Vercel → Domains, tambahkan
   `siklusku.padmawellnessid.com` **tanpa** redirect Vercel, karena pengalihan
   sudah ditangani `next.config.ts`. Pasang CNAME `siklusku` ke nilai yang
   ditampilkan Vercel, lalu tunggu sertifikat terbit.
4. **Cek produksi:** pengunjung yang belum login di `/siklusku` mendarat di
   halaman produk bercentang (atau katalog `/produk` bila ada beberapa), akun
   pembeli membuka app, tombol **Buka Siklusku** tampil di Passport, lencana
   **"Termasuk Siklusku"** tampil di halaman produk, dan subdomain dialihkan ke
   `/siklusku`.

Batas yang perlu disampaikan ke pengguna:
- Di iPhone, app layar utama punya login sendiri. Pengguna masuk sekali lagi di
  dalamnya memakai **email dan sandi**; login Google kemungkinan gagal di sana
  karena iOS membukanya di luar app.
- App terpasang tetap terbuka saat offline sampai server menolaknya sekali saat
  online. Saat Supabase gangguan, route menjawab 503 dan SW tetap menampilkan
  salinan offline; gangguan tidak pernah dianggap penolakan.

**Membangun lingkungan lain (dev/staging): jalankan migrasinya, jangan restore
dump skema.** Diukur 28 Sep 2026 saat menyiapkan dev: `supabase db dump` dari
produksi lalu `psql -f` ke project Supabase baru menghasilkan basis data yang
**lebih terbuka daripada sumbernya** — 40 tabel memegang GRANT ke `anon`
(termasuk `clients`, `screenings`, `sessions`, `profiles`) sementara produksi
hanya 5. Sebabnya: project Supabase membawa `alter default privileges … grant
all on tables to anon, authenticated` yang menyala saat `CREATE TABLE`,
pernyataan `GRANT` di dalam dump bersifat aditif, dan dump **tidak pernah
memuat satu pun `REVOKE`**. Buktinya bersih — tabel P1 yang lahir dari migrasi
yang benar-benar dijalankan punya nol grant anon; hanya yang tiba lewat restore
yang terbuka. Pakai `supabase db reset --linked`. Restore dump hanya berguna
untuk gladi bersih migrasi, dan hasilnya dibuang sesudah gladinya lulus.

**Verifikasi rilis** adalah uji asap manual, bukan E2E: skrip E2E menulis lewat
service role, dan mengarahkannya ke produksi berarti skrip uji memegang basis
data pasien. Yang membuktikan rilis berhasil ada di §9 spec — termasuk satu
pendaftaran sungguhan ke alamat di luar tim yang emailnya benar-benar tiba dan
tautannya benar-benar membuka akun. Kaki itu tidak pernah bisa diuji otomatis.
