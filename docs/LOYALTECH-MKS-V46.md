# LoyalTech MKS V4.6 Smart Print

## Audit Mikhmon V3 — rujukan fungsional
Sumber resmi `laksa19/mikhmonv3`, branch master, telah dibaca langsung:
- [print.php](https://github.com/laksa19/mikhmonv3/blob/master/voucher/print.php), blob `06a50df94b7a7371939b27e292edaeb8ac19f43b`: browser menentukan kertas, margin 7/3 mm (kiri/kanan) dan 9/3 mm (atas/bawah), voucher berderet mengikuti ruang halaman. Tidak menentukan jumlah 20 kartu per lembar; ukuran template dan kertas menentukan hasil. Menghindari pemotongan di dalam baris.
- [vpreview.php](https://github.com/laksa19/mikhmonv3/blob/master/voucher/vpreview.php), blob `abb6f2c2af547bc90b16bede79c8e26a8f0c7f04`: aturan cetak yang sama untuk contoh.
- [default.php](https://github.com/laksa19/mikhmonv3/blob/master/voucher/default.php), blob `2f335d85ead712da7b63a656e2270a5f65bf2acf`: lebar nominal 220 px, QR nominal 80 px; varian kode tunggal/username dan password.
- [default-small.php](https://github.com/laksa19/mikhmonv3/blob/master/voucher/default-small.php), blob `16403c0a17375e15a791dcc5c32c705e5a60e0fc`: lebar nominal 160 px, template ringkas berbeda dengan LoyalTech.
Tidak ada dimensi tinggi universal MKS di sini. File sumber PHP Mikhmon memuat lisensi GPL; implementasi LoyalTech ini independen, hanya menggunakan prinsip fungsional natural flow dan margin, tidak menyalin kode, aset, atau desain asli Mikhmon.

## Cara cetak
Administrator dan agen memakai engine dan tata letak yang sama melalui dialog pilihan template MKS.
- Default: F4 landscape 330 × 210 mm, 4 baris × 5 kolom, 20 voucher, margin masing-masing 5 mm, jarak 2 mm.
- Fit to Page: kedua sumbu mengisi area cetak; kartu menyesuaikan tata letak dengan skala seragam, tidak meregangkan QR/logo. Untuk kartu sangat sempit, bidang kredensial dan QR ditumpuk agar muat. A4 Landscape default kira-kira 55,6 × 48,3 mm/kartu; F4 62,2 × 48,3 mm/kartu. Toleransi pembulatan cetak 0,8 mm per halaman.
- Original MKS: skala seragam mempertahankan rasio 190:98. Lebar/tinggi dibatasi oleh ruang yang tersedia. Jika rasio kartu dan kertas berbeda, sisa ruang kosong tidak dapat diisi tanpa mengubah rasio, jumlah kartu atau jarak.
- Mikhmon V3 Style: gunakan ukuran asli kartu LoyalTech 190 × 98 CSS px (sekitar 50,27 × 25,93 mm), preset margin Mikhmon yang diverifikasi dan jarak natural flow; jumlah kolom dan baris dihitung sesuai area cetak. Misalnya F4 landscape dapat memuat 42 kartu, bukan 20. Ini adalah mode opsional, bukan pengganti default Fit to Page 20.
- Legal (215,9 × 355,6 mm), A4 (210 × 297 mm), F4 (210 × 330 mm) dan Custom, portrait/landscape.
- Pengaturan margin, jarak, garis potong, border, background, centering, jumlah baris/kolom, dan reset tersedia. Konfigurasi valid disimpan per akun di browser (bukan sinkronisasi antar-perangkat). Preview diagram otomatis memperlihatkan komposisi dan jumlah lembar; Preview voucher membuka data yang dipilih sebenarnya.
- Tombol Cetak / Simpan PDF membuka dialog cetak browser. Pilih kertas/orientasi sesuai pengaturan, skala 100%, nonaktifkan header/footer browser, dan pilih Save as PDF jika ingin PDF. Browser/driver tidak dapat dipaksa menggunakan F4 atau menghilangkan header/footer lewat kode halaman. Ini **bukan** mekanisme unduh PDF server langsung.
- Periksa printer fisik: printable-area perangkat dapat lebih kecil daripada margin CSS; sesuaikan margin berdasarkan hasil cetak. Jika dikonfigurasi dengan ukuran terlalu kecil, engine menolak cetak dan menyarankan pengurangan baris/kolom.
- Warna harga dan footer tetap mengikuti nominal; diagonal mengikuti agen. Teks kuota/durasi unlimited disembunyikan independen. Seluruh kredensial dan QR tersedia; alternatif tema/thermal tidak diubah.

## Pengujian
`node --test frontend/tests/mks-native.test.mjs` — 11 test PASS pada Node 24.24.0 di workspace (render, QR matrix, URL, warna, layout fisik, mode, pagination HTML, preferensi dan validasi).
`node --test frontend/tests/mks-print-pdf.test.mjs` — memerlukan Chromium/Chrome dan Poppler `pdfinfo`/`pdftotext`:
- menguji jumlah halaman untuk 1/19/20/21/40/41/100/500 voucher, ukuran A4/F4/Legal/Custom, portrait/landscape, Original/Fit/Flow;
- memastikan setiap kode dummy tercetak tepat satu kali dan tidak ada header URL file;
- dengan `MKS_PREVIEW_DIR=./mks-previews`, menyimpan PDF A4 dan F4 dari hasil Chromium yang benar-benar dirender.
Belum berhasil menjalankan Chromium di sandbox karena wrapper /usr/bin/chromium menunjuk binary yang tidak terpasang (exit 127). Jalankan CI untuk bukti PDF dan lakukan pemeriksaan visual/pemindaian QR/printer fisik sebelum menerima deployment. Tidak mengklaim PDF/QR scanning fisik berhasil berdasarkan hitungan HTML atau matrix saja.
