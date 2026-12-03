# KADIN Kota Bandung

Situs KADIN Kota Bandung untuk informasi organisasi, berita, dan pendaftaran anggota. Dasbor sekretariat digunakan untuk mengelola pengajuan, berita, dan kepengurusan.

Dibangun dengan Express, EJS, dan Lenis. SQLite digunakan secara bawaan untuk pengembangan lokal. Database produksi memakai PostgreSQL di Supabase.

## Jalankan secara lokal

Gunakan Node.js 24 atau lebih baru.

```powershell
npm ci
npm run dev
```

Buka [beranda lokal](http://127.0.0.1:3000/).

## Deploy

Impor proyek ke Vercel dan gunakan `npm run build`. Untuk database baru, siapkan [schema Supabase](database/supabase.sql) dengan `npm run db:setup` setelah konfigurasi koneksi tersedia.

Simpan konfigurasi lokal di `.env.local` dan konfigurasi produksi di Environment Variables Vercel.

## Tes

```powershell
npm test
```
