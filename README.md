# KADIN Kota Bandung

Website memakai Express, EJS, dan Lenis. Better Auth menangani akun anggota dan sesi aplikasi. Untuk database PostgreSQL Supabase, password admin diverifikasi oleh Supabase Auth. Preview lokal tanpa `DATABASE_URL` memakai SQLite di `.local/kadin.db`.

## Jalan di lokal

Gunakan Node.js 24 atau lebih baru. Dari folder proyek jalankan:

```powershell
npm ci
npm run dev
```

Buka [Beranda lokal](http://127.0.0.1:3000). Database dan rahasia sesi lokal dibuat saat pertama berjalan. Lihat `.env.example` jika perlu mengubah port atau koneksi database.

## Buat admin preview SQLite

Jalankan dari PowerShell 7. Isi alamat yang ingin dipakai, lalu masukkan password dengan minimal 12 karakter saat diminta.

```powershell
$env:ADMIN_EMAIL = Read-Host 'Email admin lokal'
$env:ADMIN_PASSWORD = Read-Host 'Password admin lokal' -MaskInput
npm run admin:create
Remove-Item Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

Buka [Dasbor Sekretariat](http://127.0.0.1:3000/admin) langsung dan masuk dengan akun itu. Pendaftar memakai tombol **Cek Pengajuan** di bagian Keanggotaan untuk melihat atau memperbaiki pengajuan. Dari dasbor, petugas bisa memeriksa pengajuan, menerbitkan berita, mengganti masa bakti, dan mengatur kredit TACTLINK.

## Supabase

Untuk proyek baru atau schema versi lama, jalankan seluruh [database/supabase.sql](database/supabase.sql) dari SQL Editor Supabase. File ini menyiapkan tabel akun, pengajuan, unggahan cover, dan gambar QR TACTLINK di schema privat `kadin`. Setelah transaksi selesai, hasil `tabel_kadin` menampilkan daftar tabel yang tersedia. Pilih `kadin` di Table Editor untuk melihat tabelnya dan simpan schema ini di luar daftar schema yang diekspos Data API.

Untuk menghubungkan aplikasi lokal, isi `.env.local` dengan `DATABASE_URL` dari **Connect → Session pooler** Supabase (port `5432`). Isi `SUPABASE_DB_CA` dengan PEM sertifikat dari **Database Settings → SSL Configuration**. Pakai URL proyek dan publishable key proyek yang sama untuk `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY`. Nama variabel dengan awalan `NEXT_PUBLIC_` juga terbaca. Jalankan `npm run db:setup` untuk menyiapkan schema dan data awal.

### Admin Sekretariat

1. Buka **Authentication → Users** di Supabase. Pilih akun sekretariat yang emailnya sudah dikonfirmasi, lalu salin UID.
2. Buka **Table Editor → kadin → user**. Edit baris dengan email yang sama (huruf kecil), isi `supabase_user_id` dengan UID tadi dan set `role` ke `admin`. Untuk baris baru, isi juga `id` dengan UID, `name` dengan nama petugas, `email` dengan email yang sama, dan `emailVerified` dengan `true`.
3. Masuk melalui [Dasbor Sekretariat](http://127.0.0.1:3000/admin/masuk) memakai email dan password dari **Authentication → Users**. Password disimpan dan diatur di Supabase Auth. Untuk mencabut akses dasbor, kosongkan `supabase_user_id` di baris admin.

Nilai dari formulir dan URL dikirim ke database lewat parameter terikat `$1`, `$2`, dan seterusnya. Nama tabel ditentukan oleh aplikasi.

## Vercel

Proyek mengekspor aplikasi Express dari `src/server.js`. `npm run build` menyiapkan font dan pustaka browser untuk disajikan CDN. Jalankan `npm run db:setup` sebelum deploy jika database tujuan masih baru atau membutuhkan pembaruan schema. Jika Vercel memakai database yang sudah siap, deploy dapat langsung memakai schema tersebut.

Isi `DATABASE_URL` dengan URI **Transaction pooler** Supabase (port `6543`). Isi juga `SUPABASE_DB_CA`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `BETTER_AUTH_SECRET` acak dengan minimal 32 karakter, dan `APP_URL` sesuai origin HTTPS deployment. Simpan nilai ini sebagai environment variables server. Gunakan database terpisah untuk preview yang menerima input pengujian.

Supabase Free menyediakan database PostgreSQL dengan batas paket gratis dan dapat menjeda proyek yang tidak aktif. Vercel Hobby dibatasi untuk penggunaan pribadi nonkomersial. Periksa kelayakan situs resmi sebelum deploy. [Supabase Free](https://supabase.com/pricing) · [Vercel Hobby](https://vercel.com/docs/plans/hobby)

## Pengecekan

```powershell
npm test
npm audit --omit=dev
```

Tes menjalankan server dan database terpisah sehingga data preview lokal tetap tersedia. Artikel awal merujuk ke unggahan Instagram yang dicatat di [DESIGN.md](DESIGN.md). Persetujuan foto ketua, daftar pengurus lengkap, syarat dan unggahan anggota, pemulihan akun lewat email, alamat sekretariat, serta kebijakan privasi produksi mengikuti konfirmasi yang dicatat di [PRD.md](PRD.md).
