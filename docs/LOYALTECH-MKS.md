# MKS LoyalTech WiFi Native V4.2

Admin: Hotspot > Voucher > pilih voucher pada halaman aktif > Cetak >
MKS Loyal Tech WiFi F4 (20). Agen: Voucher > pilih voucher > Cetak >
MKS F4 atau Termal (bawaan). Template bawaan sebelumnya tetap tersedia.

Print F4 landscape 330 x 210 mm (5 kolom x 4 baris), margin 5 mm,
scale 100%, background graphics enabled, browser headers/footers off.
QR login dibuat lokal dari username/password voucher (bukan QR agen),
untuk portal hotspot LoyalTech http://loyaltech.gtlo/login. QR memuat
kredensial; perlakukan hasil cetak seperti kode voucher. Scan dan uji
satu voucher di jaringan hotspot sebelum mencetak produksi. Logo dan
telepon diambil dari pengaturan perusahaan jika tersedia; fallback
wordmark dan nomor dari template LoyalTech sebelumnya. Tidak ada
layanan QR pihak ketiga, perubahan schema atau endpoint baru.

Test unit: node --test frontend/tests/mks-native.test.mjs.
Workflow LoyalTech memeriksa rendering dan build standalone backend/
frontend dengan environment dummy. Tidak mengakses database produksi,
tidak menjalankan migrasi maupun deployment. Artifact adalah kandidat
build, bukan installer: konfigurasi runtime harus dipertahankan dan
schema resmi diverifikasi sebelum aktivasi. Remote subpath /salfanet
memiliki frontend tersendiri dan tidak otomatis diganti. Gunakan
staging dan rollback; jangan deploy jika workflow belum berhasil.


### Revisi cetak
Batas pemakaian dan kuota kosong/unlimited tidak dicetak; masa aktif tetap.
Nama agen ada di footer, dengan warna agen yang konsisten dari ID agen
(palet tetap, tanpa penambahan kolom database). Diagonal memakai tint warna
agen; warna nominal tetap mengikuti harga. Manrope (subset Latin, SIL OFL 1.1)
disematkan secara lokal untuk teks informasi/petunjuk tanpa unduhan saat cetak.
