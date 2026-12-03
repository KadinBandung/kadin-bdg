# PRD KADIN Kota Bandung

## Tujuan

Website KADIN Kota Bandung membantu pelaku usaha melihat kepengurusan yang aktif, membaca berita organisasi, dan mengajukan pendaftaran anggota baru. Tim sekretariat memeriksa pengajuan serta mengelola berita, kepengurusan, dan kredit TACTLINK melalui dasbor admin.

## Pengguna

| Pengguna | Kebutuhan |
| Pelaku usaha dan calon anggota | Memahami syarat, menyiapkan data, dan mengirim pengajuan ke sekretariat Kota Bandung. |
| Anggota, mitra, dan pengunjung | Melihat susunan pengurus, mengikuti berita dan kegiatan, serta menghubungi sekretariat. |
| Admin sekretariat | Memeriksa pengajuan anggota, menerbitkan berita, memperbarui kepengurusan, dan mengatur tampilan kredit TACTLINK. |

## Situs publik

Menu **Tentang KADIN**, **Kepengurusan**, **Keanggotaan**, dan **Kontak** mengarah ke section di Beranda. **Berita** dan **Daftar Anggota** membuka halaman sendiri. Tombol **Daftar Anggota** tersedia di bar navigasi desktop dan mobile. Di section Keanggotaan, **Cek Pengajuan** mengarah ke `/masuk` untuk melihat status pengajuan.

| Bagian | Isi dan tindakan |
| --- | --- |
| Beranda | Pembuka dengan foto Graha KADIN dan tombol **Daftar Anggota**, video profil di bagian Tentang, ringkasan kepengurusan, panduan singkat keanggotaan, berita dari database, serta kontak sekretariat. |
| Section Tentang KADIN | Profil organisasi dan video yang diberikan KADIN Kota Bandung. |
| Section Kepengurusan | Ketua, masa bakti, dan susunan pengurus aktif menurut bidang. Nama, jabatan, dan foto mengikuti data sekretariat. |
| Section Keanggotaan | Jenis anggota, manfaat, syarat, panduan, dan tombol untuk memulai pendaftaran atau melihat status. Isi mengikuti ketentuan yang dikonfirmasi sekretariat. |
| Berita | Daftar dan halaman detail artikel yang sudah terbit. Beranda menampilkan berita terbaru terlebih dahulu, dan pengunjung dapat memilih judul lain untuk disorot. |
| Section Kontak | Kanal kontak sekretariat dan Instagram organisasi. Alamat mengikuti data yang dikonfirmasi sekretariat. |
| Daftar Anggota | Formulir dan pratinjau pengajuan pada halaman tersendiri. |

### Pendaftaran anggota baru

**Cek syarat → Pilih tipe keanggotaan dan isi form → Cek ulang → Kirim pengajuan**

1. **Cek syarat.** Tampilkan ketentuan sesuai tipe keanggotaan yang dipilih. Gunakan informasi usaha, organisasi, atau unggahan dokumen tambahan hanya jika sekretariat mengonfirmasi kebutuhan tersebut.
2. **Isi form.** Form awal memiliki **Tipe Keanggotaan**, **Nama Lengkap**, **Nomor Handphone**, **Email**, **Password**, dan **Konfirmasi Password** sebagai kolom wajib. Pilihan tipe adalah **UMKM**, **Perusahaan**, **Asosiasi**, dan **Lainnya**. Gunakan formulir yang diberikan sebagai acuan untuk pernyataan kebenaran data dan persetujuan kebijakan privasi. [Form Buat Akun](https://kadin-kotabandung.org/daftar/) · [Kebijakan Privasi rujukan](https://kadin-kotabandung.org/kebijakan-privasi/)
3. **Cek ulang.** Tampilkan ringkasan tipe, nama, dan data kontak, serta nama berkas jika tersedia. Tombol **Ubah** membuka bagian terkait dengan isian yang masih tersedia. Tampilkan pernyataan kebenaran data dan tautan kebijakan privasi sebelum pendaftar menyetujui dan mengirim. Password, konfirmasi, dan hash tidak pernah muncul di ringkasan.
4. **Kirim pengajuan.** Buat akun pendaftar dan simpan pengajuan. Tampilkan **Menunggu pemeriksaan** setelah pengajuan tersimpan. Cegah pengajuan ganda saat tombol ditekan ulang atau permintaan dicoba kembali setelah koneksi terputus.

Pendaftar memakai **Cek Pengajuan** di bagian Keanggotaan dan memverifikasi email serta password pendaftaran untuk membaca status pengajuannya. Saat statusnya **Perlu Perbaikan**, pendaftar mengubah data yang diminta dan mengirim ulang pengajuan yang sama. Status kembali ke **Menunggu pemeriksaan** agar sekretariat bisa memeriksanya lagi. Penetapan keanggotaan dan penerbitan KTA mengikuti prosedur resmi KADIN. Gunakan database pengembangan untuk menguji alur di lokal.

## Dasbor admin

Sekretariat membuka `/admin` langsung dan masuk melalui `/admin/masuk`. Dasbor memakai navigasinya sendiri. Akses masuk di situs publik melayani akun anggota.

| Bagian | Alur dan hasil |
| --- | --- |
| Pengajuan Anggota | Daftar menampilkan nama, **Setujui**, **Tolak**, dan **Detail**. Pop-up detail menampilkan data pengajuan dan opsi hapus dengan konfirmasi. Keputusan **Disetujui** atau **Ditolak** tampil di akun pendaftar. Pengajuan lama yang berstatus **Perlu Perbaikan** tetap bisa dikoreksi dari akun pendaftar. |
| Berita | Buat artikel dengan judul dan narasi. Admin dapat memasukkan URL HTTPS langsung untuk cover dan tautan Instagram atau YouTube. **Simpan Draf → Pratinjau → Terbitkan.** Beranda menampilkan tiga berita terbit terbaru dengan cover, cuplikan narasi, dan akses ke media yang tersedia. Daftar dan detail berita hanya menampilkan artikel terbit. Pratinjau tersedia bagi admin yang sudah masuk. |
| Kepengurusan | Siapkan susunan per masa bakti. Setiap pengurus memiliki nama, jabatan, bidang, dan foto jika tersedia. Profil ketua dapat memuat tautan Instagram. Mengaktifkan satu periode memperbarui Beranda dan halaman Kepengurusan bersamaan. |
| Pengaturan Situs | Simpan nilai toggle **Tampilkan kredit TACTLINK**. **ON** menampilkan kartu TACTLINK di atas footer dan kredit **Powered by TACTLINK** di footer. **OFF** menyembunyikan keduanya. Pilihan tetap berlaku setelah halaman dimuat ulang. |

Perubahan konten dan pengaturan hanya bisa dilakukan admin yang sudah masuk. Petugas yang berwenang dapat mengakses data dan berkas pengajuan. Pendaftar hanya dapat mengakses miliknya sendiri. Serahkan penanganan password dan pemulihan akun ke komponen autentikasi yang terpelihara. Password mentah dan konfirmasi tidak disimpan, dicatat di log, atau diperlihatkan kepada petugas.

## Ketentuan build dan deploy

- **Stack dan biaya.** Pilih HTML, CSS, dan JavaScript atau Next.js saat build. Gunakan opsi paling ringan yang memenuhi kebutuhan situs, dasbor, autentikasi, dan database. Targetkan pustaka dan fitur gratis. Periksa kuota serta ketentuan layanan sesuai kebutuhan produksi.
- **Lokal dulu.** Build, jalankan, dan uji fitur di lokal. Semua perintah Git, termasuk inisialisasi repositori, commit, dan push, serta deploy ke Vercel menunggu instruksi eksplisit dari pemilik proyek.
- **GitHub dan Vercel.** Setelah diminta, simpan kode di GitHub dan hubungkan repositori ke Vercel. Uji perubahan di Preview Deployment dari branch fitur atau pull request. Deploy produksi dari branch `main`. Kelayakan paket gratis untuk produksi perlu dikonfirmasi karena Vercel mendeskripsikan Hobby sebagai paket untuk penggunaan pribadi nonkomersial. [Integrasi Vercel dan GitHub](https://vercel.com/docs/git/vercel-for-github) · [Ketentuan Vercel Hobby](https://vercel.com/docs/plans/hobby)
- **Database persisten.** Simpan akun, artikel, data pengurus, toggle TACTLINK, dan pengajuan anggota di PostgreSQL Supabase. Koneksi Vercel memakai Transaction pooler dan kredensial server. SQLite dipakai untuk preview lokal tanpa koneksi Supabase. Gunakan database terpisah dari produksi untuk Preview Deployment. [Koneksi Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Environment Vercel](https://vercel.com/docs/deployments/environments)
- **Versi dan keamanan.** Saat build dan sebelum deploy, cek versi stabil terbaru yang kompatibel serta advisori keamanan framework, runtime, Lenis, dan dependensi. Simpan lockfile saat memakai package manager. Validasi permintaan di server, periksa izin setiap operasi admin, dan simpan rahasia di konfigurasi server.
- **Urutan kerja.** Kerjakan per fitur. Untuk setiap section, selesaikan dan cek tampilan **mobile → tablet → desktop**. Periksa tampilan dan interaksi di ketiga ukuran sebelum pindah ke section berikutnya.
- **Struktur proyek.** Ikuti konvensi stack yang dipilih. Tempatkan halaman dan rute, komponen, gaya dan motion, kode server, serta akses database sesuai perannya. Dekatkan file yang khusus untuk satu fitur. Simpan aset bawaan di lokasi aset publik, skema dan migrasi di lokasi standar alat database, serta unggahan lewat dasbor di penyimpanan persisten. Batasi akses ke dokumen pendaftar jika fitur unggah digunakan.
- **Penulisan dan revisi kode.** Pakai penamaan yang jelas, struktur konsisten, dan formatter sesuai stack. Jangan tambahkan komentar buatan AI atau catatan revisi di source code. Saat merevisi, ganti bagian terkait secara langsung dan hapus kode lama beserta komentar yang sudah tidak berlaku. Hapus juga blok kode lama yang dinonaktifkan lewat komentar.

## Konten dan keputusan yang masih terbuka

- **Kepengurusan.** Herwin Muchtar tercatat sebagai ketua masa bakti 2026–2031. Sekretariat perlu mengonfirmasi penulisan nama untuk situs, menyediakan potret resmi, dan melengkapi daftar pengurus per bidang. [Liputan pengukuhan](https://mediaindonesia.com/jabar/berita/942813/ketua-umum-kadin-jabar-kukuhkan-ketua-baru-kadin-bandung-didorong-jadi-barometer-utama)
- **Keanggotaan.** Konfirmasi syarat per tipe anggota, dokumen atau data usaha tambahan yang memang dibutuhkan, biaya bila ada, dan petugas yang berwenang. Minta sekretariat meninjau teks persetujuan serta kebijakan privasi sesuai cara website baru menangani akun, pengajuan, dan embed.
- **Sekretariat.** Bio Instagram mencantumkan Jl. Talaga Bodas No. 31, sementara halaman kebijakan privasi lama mencantumkan alamat berbeda. Konfirmasi alamat dan kontak tujuan sebelum diterbitkan. [Instagram organisasi](https://www.instagram.com/kadin.kota.bandung/) · [Kebijakan Privasi rujukan](https://kadin-kotabandung.org/kebijakan-privasi/)
- **Berita.** Bahan Instagram terpilih tercatat di [DESIGN.md](DESIGN.md). Admin menyimpan URL sumber untuk embed YouTube dan unggahan publik Instagram. Bagian berita di Beranda tampil setelah ada artikel terbit. Setiap angka dan klaim faktual pada konten publik harus bisa dirujuk ke sumbernya.

## Kriteria penerimaan

- [ ] Pengunjung bisa membuka panduan dan formulir pendaftaran dari Beranda dan Keanggotaan.
- [ ] Pendaftar bisa mengecek ulang tanpa menampilkan password. Konfirmasi muncul setelah pengajuan tersimpan, dan percobaan kirim ulang akibat gangguan koneksi tidak membuat pengajuan ganda.
- [ ] Petugas yang berwenang bisa mencatat perbaikan dan menandai pemeriksaan selesai. Pendaftar hanya bisa membuka pengajuannya sendiri serta mengirim koreksi untuk pengajuan yang sama saat diminta.
- [ ] Admin dapat menyimpan draf, memeriksa pratinjau, dan menerbitkan berita. Situs publik hanya menampilkan artikel terbit.
- [ ] Embed eksternal baru dimuat saat pengunjung memilihnya. Tautan sumber tetap tersedia jika pemutar atau unggahan tidak bisa dimuat.
- [ ] Perubahan periode aktif tampil konsisten di Beranda dan Kepengurusan.
- [ ] Kredit TACTLINK tampil sesuai status ON atau OFF setelah halaman publik dimuat ulang.
- [ ] Build dan alur utama bisa dijalankan dan diuji di lokal.
- [ ] Setelah fase deployment dimulai, Preview di Vercel bisa dipakai untuk menguji perubahan tanpa menyentuh data produksi, dan data publik tetap tersimpan setelah redeploy.
- [ ] Section utama Beranda, transisi Lenis, dan akses keyboard lolos cek pada mobile, tablet, dan desktop sesuai [DESIGN.md](DESIGN.md).

Lihat [DESIGN.md](DESIGN.md) untuk komposisi, palet, aset, dan perilaku antarmuka.
