# KKP Insight — Produksi Perikanan & Intelijen Komoditas

Dashboard eksekutif untuk data statistik produksi perikanan Kementerian Kelautan dan
Perikanan (KKP). Seluruh angka dihitung langsung dari tiga CSV mentah KKP melalui pipeline
ETL yang dapat diaudit. **Tidak ada data dummy, angka contoh, atau fallback sintetis.**

Stack: **Next.js 16 (App Router, TypeScript) + FastAPI + Pandas/NumPy + Parquet**.

---

## 1. Fitur

| Halaman | Isi |
| --- | --- |
| `/` Executive Overview | KPI total volume, nilai, harga/kg, sentra provinsi, komoditas utama, peta 38 provinsi, komposisi jenis usaha, distribusi matra, konsentrasi wilayah, peringkat provinsi & komoditas, insight otomatis. |
| `/sub-sector` | Struktur jenis usaha & sub-sektor, distribusi matra, tren historis 2017–2025 dengan penanda tahun cakupan parsial, benchmark unit usaha, efisiensi harga. |
| `/commodities` | Treemap hierarki kelompok → komoditas, pemimpin volume vs nilai, sebaran harga (P25/median/P75/P90), outlier harga, kesenjangan peringkat volume–nilai. |
| `/regional` | Peta choropleth interaktif, Gini & HHI, kurva Lorenz, peringkat provinsi dan kabupaten/kota, drill-down provinsi/kabupaten. |
| `/deep-dive` | Scatter kuadran volume vs nilai (log), heatmap spesialisasi wilayah × kelompok, statistik harga, outlier IQR. |
| `/explorer` | Tabel TanStack dengan pencarian, pengurutan, dan paginasi server-side, ekspor CSV, serta panel **Audit Kualitas Data & Pipeline ETL**. |

Fitur lintas halaman:

- Filter global bertingkat: tahun, provinsi, kabupaten/kota, jenis usaha, matra, kelompok
  ikan, jenis ikan; chip filter aktif dan tombol reset.
- Metrik **Volume (Ton)** / **Nilai (Rp)** yang konsisten di kartu, grafik, peta, dan peringkat.
- Peta 38 provinsi (termasuk provinsi pemekaran Papua) yang bisa diklik untuk memfilter
  seluruh dashboard; klik provinsi yang sama untuk melepas filter. Peta memakai SVG lokal
  dengan skala warna logaritmik dan tooltip volume/nilai/harga.
- Filter tersimpan di URL (`?tahun=2025&provinsi=...`) sehingga bisa dibagikan dan bertahan
  saat berpindah halaman.
- Empty state eksplisit bila kombinasi filter tidak menghasilkan baris.
- Plotly dimuat client-only (`ssr: false`), tema terang navy/teal/amber, layout responsif,
  sidebar tetap, dan header ringkas.

---

## 2. Struktur Proyek

```
.
├── backend/
│   ├── app/
│   │   ├── api/                 # dependency filter + route per halaman
│   │   ├── core/config.py       # path, prefix API, CORS, default year
│   │   ├── etl/cleaner.py       # pipeline ETL + audit_report.json
│   │   ├── models/schemas.py    # kontrak Pydantic v2
│   │   ├── services/analytics.py# agregasi, cache, insight
│   │   └── main.py              # FastAPI app
│   ├── data/
│   │   ├── raw/                 # 3 CSV mentah KKP (tidak diubah)
│   │   └── processed/           # kkp_clean.parquet + audit_report.json
│   ├── tests/
│   ├── requirements.txt
│   └── run_etl.py
├── frontend/
│   ├── public/geo/              # GeoJSON 38 provinsi + NOTICE
│   └── src/
│       ├── app/                 # 6 route App Router
│       ├── components/          # layout, filter, chart, shared, ui primitives
│       ├── hooks/               # useDashboardData, useFilterActions
│       ├── lib/                 # api client, Zod schemas, utils, constants
│       └── store/               # Zustand filter store
└── legacy/                      # app.py dashboard sosial-ekonomi lama (arsip)
```

---

## 3. Menjalankan

Prasyarat: **Python 3.11+**, **Node.js 20+**, npm.

### 3.1 Backend + ETL

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Jalankan ETL: CSV mentah -> Parquet + audit
.venv/bin/python run_etl.py

# Jalankan API
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API: <http://127.0.0.1:8000/api/health>
- Dokumentasi interaktif: <http://127.0.0.1:8000/docs>

Saat start, API memuat `kkp_clean.parquet`. Jika file belum ada, ETL dijalankan otomatis.
Untuk membangun ulang dari CSV, jalankan `run_etl.py` secara eksplisit.

### 3.2 Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local    # opsional; default sudah menunjuk 127.0.0.1:8000
npm run dev
```

Buka <http://localhost:3000>.

Build produksi:

```bash
npm run build
npm start
```

`next.config.ts` mem-proxy `/backend-api/*` ke `${BACKEND_URL}/api/*`, sehingga browser
tidak perlu konfigurasi CORS tambahan.

---

## 4. Pipeline ETL

Perintah: `cd backend && .venv/bin/python run_etl.py`

Sumber data (lihat `backend/data/raw/`):

| File | Dataset | Tahun | Baris mentah | Baris bersih |
| --- | --- | --- | ---: | ---: |
| `..._1796542300.csv` | Tangkap Laut | 2021–2025 | 88.015 | 88.013 |
| `..._1796544766.csv` | Tangkap Perairan Darat | 2019–2025 | 33.058 | 33.058 |
| `..._1796545050.csv` | Budi Daya Pembesaran | 2017–2025 | 37.217 | 37.191 |
| **Total** | | **2017–2025** | **158.290** | **158.262** |

Yang dilakukan pipeline:

1. **Deteksi header & delimiter**: melewati baris judul/metadata, mendeteksi koma/titik koma,
   dan memetakan nama kolom Indonesia.
2. **Parsing angka Indonesia**: `1.234,56` → `1234.56`; menangani nilai kosong, `-`, dan
   `#N / A`.
3. **Normalisasi satuan**: nilai `Rp 000` (ribu rupiah) dikalikan 1.000 menjadi Rupiah penuh;
   volume hanya memakai **Ton** (baris non-Ton dihitung 0, tercatat di audit).
4. **Normalisasi wilayah**: 38 provinsi, termasuk 4 provinsi pemekaran Papua; alias seperti
   `DI YOGYAKARTA`, `KEP. BANGKA BELITUNG`, dan `JAKARTA RAYA` dipetakan ke nama baku.
   0 provinsi gagal dipetakan.
5. **Inferensi matra**: 5.722 baris budidaya yang matra-nya kosong diisi dari
   `Jenis Pembesaran` (Laut/Payau/Tawar). Matra kini lengkap.
6. **Pembersihan baris**: 11 baris provisi bertanda `2026**` dibuang; 1 duplikat digabung;
   total 28 baris dibuang/digabung.
7. **Koreksi nilai 2017–2018**: seri nilai budidaya 2017–2018 lebih kecil 1.000× dari seri
   2019+ (harga implisit ~Rp 20/kg vs ~Rp 20.000/kg). Nilai dikalikan 1.000 agar konsisten
   dengan Rupiah penuh. Koreksi ini **bukan** angka dummy dan tercatat di audit
   (`value_corrections`, 5.722 baris).
8. **Audit**: menulis `backend/data/processed/audit_report.json` berisi jumlah baris, file,
   satuan, dimensi, pemeriksaan kualitas, dan koreksi nilai.

Contoh isi audit penting:

- `duplicate_rows_merged`: 1
- `zero_volume_rows`: 470 (dipertahankan; tidak memengaruhi total)
- `zero_value_rows`: 21
- `missing_kabupaten_rows`: 843 (kab/kota kosong; baris tetap dipakai untuk total provinsi)
- `non_ton_volume_rows`: 0
- `provisional_rows_dropped`: 11
- `matra_inferred_rows`: 5.722

Output:

```
backend/data/processed/kkp_clean.parquet   # 158.262 baris
backend/data/processed/audit_report.json
```

---

## 5. API

Base URL: `http://127.0.0.1:8000/api`

### Filter (berlaku di semua endpoint analitik)

| Parameter | Nilai |
| --- | --- |
| `tahun` | `2025` (default), tahun lain `2017`–`2025`, atau `all` |
| `provinsi` | satu/lebih, pisahkan `\|` (atau koma) |
| `kabupaten` | satu/lebih, pisahkan `\|` |
| `jenis_usaha` | `Budi Daya Pembesaran`, `Tangkap Laut`, `Tangkap Perairan Darat` |
| `sub_sector` | `Tangkap`, `Budidaya` |
| `matra` | `Laut`, `Payau`, `Tawar` |
| `kelompok` | kelompok ikan, pisahkan `\|` |
| `jenis_ikan` | jenis ikan (khusus Tangkap Laut), pisahkan `\|` |

Pemisah `|` dipakai (bukan koma) agar nama komoditas yang mengandung koma tetap aman.

### Endpoint

| Method | Path | Keterangan |
| --- | --- | --- |
| GET | `/api/health` | status, jumlah baris, daftar tahun |
| GET | `/api/metadata` | tahun, 38 provinsi, kab/kota, jenis usaha, matra, kelompok, jenis ikan, audit |
| GET | `/api/audit` | `{ "audit": ... }` isi audit_report.json |
| GET | `/api/overview` | KPI, komposisi, top provinsi/komoditas, peta, insight |
| GET | `/api/sub-sector` | struktur sub-sektor, matra, tren, benchmark, efisiensi |
| GET | `/api/commodities` | treemap, top volume/nilai, harga, rank gap, insight |
| GET | `/api/regional` | peta provinsi, peringkat, Gini/HHI, Lorenz, drill-down |
| GET | `/api/deep-dive` | scatter kuadran, heatmap, outlier, statistik harga; `group_by=komoditas\|provinsi` |
| GET | `/api/explorer` | tabel server-side; `page`, `page_size` (1–500), `search`, `sorting=kolom:asc\|desc` |
| GET | `/api/explorer/export` | CSV (UTF-8 BOM) mengikuti filter, pencarian, dan sorting |

Contoh:

```bash
curl "http://127.0.0.1:8000/api/overview?tahun=2025"
curl "http://127.0.0.1:8000/api/regional?tahun=all&provinsi=SULAWESI%20SELATAN"
curl "http://127.0.0.1:8000/api/explorer?tahun=2025&page=2&page_size=25&sorting=nilai_rp:desc&search=udang"
```

Respons selalu menyertakan `scope` (jumlah baris, provinsi, kab/kota, tahun) dan `filters`
(filter yang dieksekusi). Jika filter kosong, endpoint tetap `200` dengan array kosong dan
`scope.row_count = 0`; UI menampilkan empty state.

Hasil analitik di-cache di memori per kombinasi filter. Dataset di-load sekali saat startup.

---

## 6. Catatan Data & Keterbatasan

- **Cakupan tahun tidak seragam.** Budi Daya tersedia 2017–2025; Tangkap Perairan Darat
  2019–2025; Tangkap Laut 2021–2025. Tahun 2017–2018 hanya berisi budidaya. Tren dan
  benchmark menandai tahun parsial.
- **Baris 2026 dibuang.** Ekspor berisi 11 baris provisi bertanda `2026**`; baris tersebut
  bukan data final dan tidak dipakai.
- **Koreksi 2017–2018.** Nilai budidaya 2017–2018 dikalikan 1.000 dari nilai mentah agar
  setara Rupiah penuh dengan 2019+. Lihat `value_corrections` di audit dan panel audit
  Explorer. Karena koreksi ini bersifat inferensi skala, angka 2017–2018 perlu dibaca
  sebagai estimasi konsisten, bukan angka resmi terverifikasi.
- **Harga per kg adalah turunan**, dihitung `nilai_rp / (volume_ton × 1.000)`, bukan harga
  resmi KKP. Harga hanya dihitung untuk baris bervolume > 0.
- **Kab/kota kosong.** 843 baris tidak memiliki nama kabupaten/kota; baris tetap dipakai
  pada agregasi provinsi, dan kolom kab/kota tampil `—` di Explorer.
- **Tidak ada geometri kabupaten.** Drill-down kabupaten/kota ditampilkan sebagai tabel
  peringkat, bukan peta.
- **Jenis ikan hanya untuk Tangkap Laut.** Dataset lain memakai `kelompok_ikan` sebagai
  `komoditas`; UI menyesuaikan (`has_species_detail`).
- **38 provinsi** mengikuti struktur terbaru, termasuk Papua Selatan, Papua Tengah, Papua
  Pegunungan, dan Papua Barat Daya.
- **Baris bervolume nol** (470) dipertahankan agar total baris dan audit transparan; baris
  ini tidak menambah volume/nilai dan tidak dipakai pada statistik harga.

---

## 7. Audit & Verifikasi

Panel audit ada di halaman **Explorer** dan membaca `backend/data/processed/audit_report.json`
lewat `/api/audit`/`/api/metadata`. Panel menampilkan:

- jumlah baris mentah vs bersih, baris dibuang/digabung, error pipeline;
- tabel per file (dataset, baris mentah, baris bersih, satuan nilai);
- pemeriksaan kualitas (duplikat, volume/nilai negatif/nol, kab/kota kosong, non-Ton,
  baris 2026, inferensi matra, konsistensi satuan);
- koreksi nilai 2017–2018 beserta alasannya;
- definisi satuan volume, nilai, dan harga.

Smoke test manual yang sudah dijalankan:

```bash
# semua endpoint utama, tahun default & all, filter provinsi, pencarian + sorting
curl "http://127.0.0.1:8000/api/health"
curl "http://127.0.0.1:8000/api/overview?tahun=all"
curl "http://127.0.0.1:8000/api/explorer?tahun=2025&search=udang&sorting=nilai_rp:desc"
curl -o /tmp/kkp.csv "http://127.0.0.1:8000/api/explorer/export?tahun=2025"
```

Uji frontend: keenam halaman merender tanpa error konsol, peta menampilkan 38 path
provinsi, klik peta mengisi filter dan URL, klik ulang melepas filter, pergantian
tahun/metrik memperbarui data, kombinasi filter kosong menampilkan empty state, dan reset
mengembalikan tahun default.

---

## 8. Lisensi & Atribusi Data

- Data produksi: Portal Data Kementerian Kelautan dan Perikanan (KKP). Hak dan ketentuan
  penggunaan data mengikuti sumber aslinya.
- Batas wilayah: GeoJSON 38 provinsi dari
  [`denyherianto/indonesia-geojson-topojson-maps-with-38-provinces`](https://github.com/denyherianto/indonesia-geojson-topojson-maps-with-38-provinces),
  lisensi **CC BY 4.0**. Salinan atribusi ada di
  `frontend/public/geo/NOTICE.md`.
- Kode dashboard ini disediakan untuk kebutuhan internal/analitik; sesuaikan lisensi proyek
  dengan kebijakan organisasi Anda.
