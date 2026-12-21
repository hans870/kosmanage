# KosManage

Sistem manajemen dan akuntansi kos. Node.js 22+ (memakai `node:sqlite` bawaan), Express, PDFKit, ExcelJS. Tanpa build step.

## Menjalankan
    npm install
    npm start                 # http://localhost:3000, DEMO MODE aktif secara bawaan
    npm test                  # tes integrasi API (5 tes)
    npm run rehearsal         # latihan skenario video di browser, butuh Playwright dan server hidup (BASE=http://localhost:3000)

Variabel lingkungan: `PORT`, `DB_FILE` (bawaan `./data/kosmanage.db`), `DEMO_MODE=0` untuk produksi, `REKENING`, `COOKIE_SECURE=1` bila di balik HTTPS.

## Akun demo
| Peran | Username | Password |
|---|---|---|
| Admin | `admin_demo` | `AdminDemo123!` |
| Penghuni | `muhammad_farhan_wahyu_syahputra` | `TenantDemo123!` |

Admin DEMO MODE punya tombol **Reset data demo** di bilah atas. Data demo bersifat deterministik dan mengikuti tanggal hari ini.

## Aturan penting
- Kas dan pendapatan hanya dari pembayaran berstatus `terverifikasi` (view `kas_masuk`). Invoice belum lunas dihitung sebagai piutang.
- Invoice lunas ditolak server bila dibayar lagi. Indeks unik database mencegah dua pembayaran terverifikasi atau dua pembayaran menunggu pada satu invoice.
- Setiap perubahan status invoice masuk tabel `riwayat_status_invoice`.
- Rating dan saran bersifat tetap (trigger database menolak UPDATE), jadi admin tidak dapat mengubahnya.
- Password di-hash dengan scrypt. Password sementara hanya tampil sekali pada respons pembuatan akun atau reset.

## Batasan yang diketahui
- Pembayaran adalah simulasi yang diverifikasi admin; belum ada payment gateway.
- Notifikasi hanya di dalam aplikasi (tidak ada email atau WhatsApp).
- Penyusutan aset dan jurnal ganda belum ada; laporan memakai pencatatan kas ditambah piutang.
- Pembatasan percobaan login disimpan di memori proses, hilang saat server restart.
