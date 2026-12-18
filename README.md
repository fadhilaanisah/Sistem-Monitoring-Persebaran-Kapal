# Sistem Informasi Geografis untuk Monitoring Persebaran Kapal dan Analisis Potensi Tabrakan Berbasis Data AIS Menggunakan Metode CPA/TCPA

## 1. Judul Proyek

Sistem Informasi Geografis untuk Monitoring Persebaran Kapal dan Analisis Potensi Tabrakan Berbasis Data AIS Menggunakan Metode CPA/TCPA.

## 2. Deskripsi Proyek

Aplikasi web multi-page ini mengimpor data AIS berformat CSV, menampilkan posisi dan riwayat kapal pada peta, menghitung pasangan kapal yang berpotensi mendekat, serta menyediakan ringkasan dan ekspor hasil analisis. Dataset aktif disimpan pada IndexedDB di browser agar dapat dipakai bersama oleh halaman Dashboard, Monitoring, Analisis Risiko, dan Detail Kapal.

Website ini merupakan alat bantu visualisasi dan pembelajaran, bukan sistem navigasi atau sumber AIS langsung.

## 3. Fitur Utama

- **Dashboard:** ringkasan jumlah kapal, pasangan bahaya/waspada, waktu pengamatan, peta mini, dan ringkasan pasangan teratas.
- **Pengelolaan AIS:** unggah CSV hingga 900 MB melalui pemilih file atau drag-and-drop, tandai sumber data sebagai AIS asli/rekaman atau simulasi/data buatan, muat dataset simulasi contoh secara eksplisit, unduh template, hitung data valid/tidak valid, proses seluruh baris valid untuk monitoring/analisis, dan lihat pratinjau hingga 750 baris. Pemrosesan file besar tetap bergantung pada memori dan kuota penyimpanan browser.
- **Monitoring:** peta interaktif dengan penanda arah, popup informasi, pencarian nama/MMSI, jejak posisi, vektor prediksi, garis pasangan risiko, lapisan OpenSeaMap, heatmap persebaran, dan kontrol visibilitas lapisan.
- **Playback:** geser atau putar posisi kapal pada rentang waktu yang tercatat di dataset.
- **Analisis CPA/TCPA:** pilih dua kapal dari dataset untuk menghitung jarak, CPA, TCPA, dan kategori; peta menampilkan jalur proyeksi serta titik tengah posisi CPA. Tabel merangkum pasangan dalam radius pemeriksaan 30 NM, dengan filter kategori, alasan klasifikasi, dan ekspor CSV.
- **Detail kapal:** riwayat koordinat pada peta, informasi AIS terbaru, grafik SOG jika terdapat lebih dari satu titik berkecepatan valid, serta pasangan risiko.
- **Dokumentasi:** panduan penggunaan, format data, metode, klasifikasi, dan batasan.

Heatmap menunjukkan kepadatan relatif titik posisi pada dataset yang dimuat; heatmap bukan peta risiko atau prediksi kepadatan lalu lintas masa depan.

## 4. Teknologi yang Digunakan

- HTML5, CSS3, JavaScript ES modules (Vanilla JavaScript).
- [Leaflet.js](https://leafletjs.com/) untuk peta dan [Leaflet.heat](https://github.com/Leaflet/Leaflet.heat) untuk heatmap.
- [PapaParse](https://www.papaparse.com/) untuk parsing CSV.
- IndexedDB untuk penyimpanan dataset lokal lintas halaman.
- Tile jalan OpenStreetMap, OpenSeaMap untuk seamark, serta Esri World Imagery sebagai layer satelit alternatif.
- Font DM Sans dan Space Grotesk melalui Google Fonts.

Library, font, dan tile peta dimuat dari CDN; koneksi internet diperlukan untuk mengaksesnya. Dataset yang diimpor tetap disimpan lokal di browser.

## 5. Struktur Folder

```text
AIS-MARITIME-MONITORING/
├── index.html                    # Dashboard
├── pages/
│   ├── monitoring.html           # Peta monitoring
│   ├── data-ais.html              # Impor, ringkasan, dan preview AIS
│   ├── analisis-risiko.html       # Hasil CPA/TCPA
│   ├── detail-kapal.html          # Detail per MMSI
│   └── dokumentasi.html           # Panduan sistem
├── css/
│   ├── style.css                  # Tema dan komponen bersama
│   ├── dashboard.css              # Panel, tabel, dashboard, dokumentasi
│   ├── map.css                    # Peta dan detail kapal
│   └── responsive.css             # Tata letak layar kecil
├── js/
│   ├── main.js                    # Navigasi bersama
│   ├── store.js                   # IndexedDB dan pengaturan bersama
│   ├── ais-data.js                # Parsing, validasi, dan impor dataset
│   ├── cpa-tcpa.js                # Perhitungan CPA/TCPA
│   ├── map.js                     # Rendering peta dan kapal
│   ├── monitoring.js              # Perilaku halaman monitoring
│   ├── playback.js                # Kontrol playback posisi
│   ├── dashboard.js               # Ringkasan dashboard
│   ├── risk.js                    # Tabel analisis dan ekspor
│   ├── ship-detail.js             # Detail kapal dan grafik SOG
│   └── export.js                  # Utilitas ekspor CSV
├── data/
│   └── contoh_ais.csv             # Template CSV satu baris
└── README.md
```

## 6. Format Dataset AIS

Kolom wajib:

- `MMSI`: identitas kapal (teks atau angka).
- `LAT`: lintang desimal WGS84, rentang −90 sampai 90.
- `LON`: bujur desimal WGS84, rentang −180 sampai 180.

Kolom opsional: `BaseDateTime` (atau `timestamp`, `datetime`, `time`), `SOG`, `COG`, `Heading`, `VesselName`, dan `VesselType`. Nama kolom tidak peka huruf besar/kecil dan beberapa alias umum seperti `latitude`, `longitude`, `shipname`, `speed`, dan `course` didukung.

Timestamp sebaiknya ISO 8601, misalnya `2026-12-18T03:00:00Z`. SOG dinyatakan dalam knot; COG/Heading dalam derajat 0–359. Setiap baris adalah satu pengamatan kapal. Jika suatu MMSI mempunyai beberapa baris, titik dengan waktu terbaru menjadi posisi terkini dan semua titik valid dipakai sebagai riwayat. Jika waktu kosong, urutan baris digunakan untuk menentukan titik terakhir. Kapal tanpa SOG/COG valid tetap dipetakan tetapi tidak ikut perhitungan CPA/TCPA.

Contoh header:

```csv
MMSI,BaseDateTime,LAT,LON,SOG,COG,Heading,VesselName,VesselType
```

## 7. Cara Instalasi dan Menjalankan Proyek

1. Unduh atau salin seluruh folder proyek ke komputer.
2. Buka folder proyek di Visual Studio Code.
3. Pasang ekstensi **Live Server** apabila belum tersedia.
4. Klik kanan `index.html`, lalu pilih **Open with Live Server**. Alternatifnya, jalankan Live Server dan buka alamat lokal yang ditampilkan.
5. Dashboard tersedia pada root proyek; semua halaman lain dapat dibuka melalui navigasi sidebar.

Gunakan server lokal seperti Live Server karena JavaScript menggunakan ES modules dan penyimpanan IndexedDB. Jangan membuka halaman dengan skema `file://`. Koneksi internet diperlukan untuk Leaflet, PapaParse, Leaflet.heat, Google Fonts, serta tile peta. Peta tanpa koneksi internet tidak dapat memuat basemap.

## 8. Cara Menggunakan Sistem

1. Buka **Data AIS**, pilih jenis sumber lalu unggah file CSV atau muat simulasi menggunakan tombol yang tersedia. Simulasi tidak dimuat otomatis.
2. Periksa jumlah baris valid/tidak valid, MMSI unik, rentang waktu dan koordinat, serta pratinjau.
3. Buka **Monitoring Kapal** untuk mencari kapal, melihat popup, mengatur layer, atau menjalankan playback.
4. Buka **Detail Kapal**, lalu pilih MMSI atau gunakan URL `pages/detail-kapal.html?mmsi=<MMSI>`.
4. Klik penanda kapal di peta Monitoring, lalu pilih **Lihat detail kapal** pada popup untuk membuka riwayat dan informasi lengkapnya.
5. Pada **Analisis Risiko**, pilih Kapal A dan Kapal B. Peta menampilkan jalur proyeksi keduanya dan titik tengah CPA; kategori bahaya/waspada/aman serta nilai CPA/TCPA langsung diperbarui. Atur batas, tinjau tabel, lalu ekspor CSV bila diperlukan.
6. Mengunggah dataset baru menggantikan dataset aktif. Gunakan **Hapus dataset** untuk menghapus data tersimpan di browser.

## 9. Metode CPA/TCPA

Kecepatan SOG dikonversi dari knot menjadi meter per detik (1 knot = 0,514444 m/s). Posisi kapal kedua relatif terhadap kapal pertama dinyatakan sebagai vektor `r` dalam meter, dan selisih vektor kecepatan sebagai `v` dalam meter per detik. Waktu menuju pendekatan terdekat dihitung sebagai:

```text
t* = −(r · v) / |v|²
TCPA = max(t*, 0)
CPA = |r + v × TCPA|
```

Koordinat geografis diproyeksikan ke bidang lokal menggunakan 111.195 meter per derajat lintang dan faktor cosinus lintang rata-rata untuk bujur. Pasangan kapal hanya diperiksa dalam radius pencarian 30 NM. Jarak dan CPA ditampilkan dalam NM, TCPA pada tabel sebagai menit:detik.

Klasifikasi yang diterapkan:

- **Bahaya:** CPA lebih kecil dari ambang CPA dan TCPA non-negatif tidak melebihi ambang TCPA.
- **Waspada:** CPA kurang dari dua kali ambang CPA dan TCPA tidak melebihi 1,5 kali ambang TCPA; atau kapal sudah berada dalam ambang CPA tetapi proyeksi menunjukkan mereka saling menjauh.
- **Aman:** tidak memenuhi kondisi bahaya atau waspada di atas. Tabel ringkasan hanya memuat pasangan dalam radius pemeriksaan 30 NM, sedangkan pemilih pasangan memungkinkan pemeriksaan dua kapal pilihan tanpa batas radius tabel.

Ambang awal adalah CPA 0,5 NM dan TCPA 20 menit. Pengaturan ambang disimpan di localStorage dan digunakan bersama pada Dashboard, Monitoring, Analisis Risiko, serta Detail Kapal.

## 10. Batasan Sistem

Hasil analisis adalah prediksi berdasarkan data AIS yang tersedia dan asumsi bahwa kecepatan serta arah kapal tetap. Hasil bukan jaminan tabrakan akan atau tidak akan terjadi, bukan pengganti kewaspadaan operator, dan tidak digunakan untuk keputusan navigasi keselamatan.

Data simulasi berbeda dari AIS asli. Sistem belum real-time karena belum terhubung ke sumber AIS langsung. Pendekatan bidang datar dapat kurang akurat pada jarak jauh atau lintang tinggi. Data disimpan lokal di IndexedDB pada browser/perangkat ini, tidak dikirim ke server, dan dapat hilang jika data situs browser dibersihkan.

## 11. Pengembang

- Nama: ______________________________
- Institusi / Program Studi: ______________________________
- Tahun: ______________________________
