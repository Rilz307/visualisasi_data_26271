# KKP Insight — Produksi Perikanan & Intelijen Komoditas

Dashboard eksekutif untuk data statistik produksi perikanan Kementerian Kelautan dan
Perikanan (KKP). Seluruh angka dihitung langsung dari dataset KKP yang sudah dibersihkan.
**Tidak ada data dummy, angka contoh, atau fallback sintetis.**

Aplikasi ini adalah **Next.js Full-Stack mandiri**: UI, API Route Handlers, dan mesin
analitik berjalan dalam satu proses dan satu deployment. Tidak ada server backend terpisah,
tidak ada Python, dan tidak ada database eksternal.

Stack: **Next.js 16 (App Router) + TypeScript + Route Handlers + Zod + SWR + Zustand +
TanStack Table + Plotly + Tailwind CSS 4**.

---

## 1. Fitur

| Halaman | Isi |
| --- | --- |
| `/` Executive Overview | KPI total volume, nilai, harga/kg, sentra provinsi, komoditas utama, peta 38 provinsi, komposisi jenis usaha, distribusi matra, konsentrasi wilayah, peringkat provinsi & komoditas, insight otomatis. |
| `/sub-sector` | Struktur jenis usaha & sub-sektor, distribusi matra, tren historis 2017–2025 dengan penanda tahun cakupan parsial, benchmark unit usaha, efisiensi harga. |
| `/commodities` | Treemap hierarki kelompok → komoditas, pemimpin volume vs nilai, sebaran harga (P25/median/P75/P90), outlier harga, kesenjangan peringkat volume–nilai. |
| `/regional` | Peta choropleth interaktif, Gini & HHI, kurva Lorenz, peringkat provinsi dan kabupaten/kota, drill-down provinsi/kabupaten. |
| `/deep-dive` | Scatter kuadran volume vs nilai (log), heatmap spesialisasi wilayah × kelompok, statistik harga, outlier IQR. |
| `/explorer` | Tabel TanStack dengan pencarian, pengurutan, dan paginasi server-side, ekspor CSV, serta panel **Audit Kualitas Data**. |

Fitur lintas halaman:

- Filter global bertingkat: tahun, provinsi, kabupaten/kota, jenis usaha, matra, kelompok
  ikan, jenis ikan; chip filter aktif dan tombol reset.
- Metrik **Volume (Ton)** / **Nilai (Rp)** yang konsisten di kartu, grafik, peta, dan peringkat.
- Peta 38 provinsi (termasuk provinsi pemekaran Papua) yang bisa diklik untuk memfilter
  seluruh dashboard; klik provinsi yang sama untuk melepas filter.
- Filter tersimpan di URL (`?tahun=2025&provinsi=...`) sehingga bisa dibagikan dan bertahan
  saat berpindah halaman.
- Empty state eksplisit bila kombinasi filter tidak menghasilkan baris.
- Plotly dimuat client-only (`ssr: false`), layout responsif, sidebar tetap, dan header ringkas.
- Semua respons API divalidasi dengan Zod sebelum dirender.

---

## 2. Arsitektur

```
.
├── frontend/                        # Satu-satunya aplikasi yang di-deploy
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/                 # Route Handlers (pengganti 7 router FastAPI)
│   │   │   │   ├── overview/route.ts
│   │   │   │   ├── sub-sector/route.ts
│   │   │   │   ├── commodities/route.ts
│   │   │   │   ├── regional/route.ts
│   │   │   │   ├── deep-dive/route.ts
│   │   │   │   ├── explorer/route.ts
│   │   │   │   ├── explorer/export/route.ts
│   │   │   │   ├── metadata/route.ts
│   │   │   │   ├── audit/route.ts
│   │   │   │   └── health/route.ts
│   │   │   ├── page.tsx             # 6 halaman dashboard
│   │   │   ├── sub-sector/
│   │   │   ├── commodities/
│   │   │   ├── regional/
│   │   │   ├── deep-dive/
│   │   │   └── explorer/
│   │   ├── data/
│   │   │   ├── kkp/2017.json … 2025.json   # Dataset siap pakai (~8 MB total)
│   │   │   └── audit.json                  # Laporan audit ETL
│   │   ├── lib/
│   │   │   ├── dataService.ts       # Mesin analitik server-side
│   │   │   ├── apiParams.ts         # Parser filter query
│   │   │   ├── api.ts               # Client fetch ke /api
│   │   │   ├── schemas.ts           # Kontrak Zod
│   │   │   └── utils.ts, constants.ts
│   │   ├── components/              # layout, filter, chart, shared, ui
│   │   ├── hooks/                   # useDashboardData, useFilterActions
│   │   └── store/                   # Zustand filter store
│   ├── public/geo/                  # GeoJSON 38 provinsi + NOTICE
│   └── package.json
├── legacy/                          # arsip dashboard lama (tidak dipakai)
└── README.md
```

### Cara kerja

1. Dataset bersih diekspor menjadi JSON terstruktur per tahun (dictionary-encoded agar
   ringan). File ini dibundel oleh Next.js dan dibaca oleh `src/lib/dataService.ts`.
2. `dataService.ts` memuat dataset sekali per proses, membangun lookup filter, lalu
   menghitung agregasi, ranking, Gini/HHI, Lorenz, kuadran, heatmap, outlier, insight,
   paginasi, dan CSV.
3. Route Handler di `src/app/api/...` hanya mem-parse query lalu memanggil `dataService`.
4. Frontend memanggil `/api/...` (bukan server eksternal) melalui `src/lib/api.ts`.

Tidak ada dependensi native (Parquet/Pandas) di runtime Node.js. Tidak ada variabel
environment yang wajib diisi.

---

## 3. Menjalankan Secara Lokal

Prasyarat: **Node.js 20+** dan npm.

```bash
cd frontend
npm install
npm run dev
```

Buka <http://localhost:3000>. API lokal tersedia di <http://localhost:3000/api/health>.

Build produksi:

```bash
cd frontend
npm run build
npm start
```

Pemeriksaan tipe tanpa build:

```bash
cd frontend
npx tsc --noEmit
```

> Tidak perlu menjalankan server Python/uvicorn, memasang Parquet, atau menyalin file
> `.env`. Semua route memakai data yang sudah dibundel.

---

## 4. Deploy Sekali Klik ke Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FRilz307%2Fvisualisasi_data_26271&root-directory=frontend&project-name=kkp-insight)

Tombol di atas sudah mengatur **Root Directory = `frontend`**. Jika mengimpor repositori
secara manual di dashboard Vercel:

| Pengaturan | Nilai |
| --- | --- |
| Framework Preset | **Next.js** (terdeteksi otomatis) |
| Root Directory | **`frontend`** |
| Build Command | `npm run build` |
| Install Command | `npm install` |
| Output Directory | `.next` (default) |
| Environment Variables | **tidak ada** |

Alternatif via CLI:

```bash
cd frontend
npx vercel          # preview
npx vercel --prod   # production
```

Karena UI dan API berada di aplikasi yang sama, tidak ada URL backend, CORS, cold start
Python, atau deployment kedua yang perlu dikelola.

---

## 5. API (Route Handlers Internal)

Base URL lokal: `http://localhost:3000/api`. Kontrak request/response dipertahankan sama
dengan API sebelumnya.

### Filter global (berlaku di semua endpoint analitik)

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
| GET | `/api/audit` | `{ "audit": ... }` isi laporan audit |
| GET | `/api/overview` | KPI, komposisi, top provinsi/komoditas, peta, insight |
| GET | `/api/sub-sector` | struktur sub-sektor, matra, tren, benchmark, efisiensi |
| GET | `/api/commodities` | treemap, top volume/nilai, harga, rank gap, insight |
| GET | `/api/regional` | peta provinsi, peringkat, Gini/HHI, Lorenz, drill-down |
| GET | `/api/deep-dive` | scatter kuadran, heatmap, outlier, statistik harga; `group_by=komoditas\|provinsi` |
| GET | `/api/explorer` | tabel server-side; `page`, `page_size` (1–500), `search`, `sorting=kolom:asc\|desc` |
| GET | `/api/explorer/export` | CSV (UTF-8 BOM) mengikuti filter, pencarian, dan sorting |

Contoh:

```bash
curl "http://localhost:3000/api/overview?tahun=2025"
curl "http://localhost:3000/api/regional?tahun=all&provinsi=SULAWESI%20SELATAN"
curl "http://localhost:3000/api/explorer?tahun=2025&page=2&page_size=25&sorting=nilai_rp:desc&search=udang"
curl -o kkp_2025.csv "http://localhost:3000/api/explorer/export?tahun=2025"
```

Respons selalu menyertakan `scope` (jumlah baris, provinsi, kab/kota, tahun) dan `filters`
(filter yang dieksekusi). Jika filter kosong, endpoint tetap `200` dengan array kosong dan
`scope.row_count = 0`; UI menampilkan empty state.

Hasil analitik di-cache di memori per kombinasi filter. Dataset dimuat sekali per proses.

---

## 6. Data & Format JSON

Dataset asli berisi **158.262 baris** hasil pembersihan tiga ekspor CSV KKP:

| Dataset | Tahun | Baris bersih |
| --- | --- | ---: |
| Tangkap Laut | 2021–2025 | 88.013 |
| Tangkap Perairan Darat | 2019–2025 | 33.058 |
| Budi Daya Pembesaran | 2017–2025 | 37.191 |
| **Total** | **2017–2025** | **158.262** |

Ringkasan dimensi: 38 provinsi, 529 kabupaten/kota, 3 jenis usaha, 2 sub-sektor, 3 matra,
195 kelompok ikan, 1.167 komoditas.

File `frontend/src/data/kkp/<tahun>.json` memakai format columnar ringkas:

```json
{
  "tahun": 2025,
  "columns": ["provinsi", "kabupaten_kota", "..."],
  "dimensions": { "provinsi": ["", "ACEH", "BALI", "..."], "...": [] },
  "rows": [[0, 0, 0, 5, 2, 0, 0, 0, 1, 0, 1, 123.45, 6789000.0, 1]]
}
```

- `columns` menentukan urutan 11 dimensi.
- `dimensions[kolom]` adalah kamus nilai; setiap baris menyimpan indeksnya.
- Tiga angka terakhir pada setiap baris adalah `volume_ton`, `nilai_rp`, dan `row_count`.
- `harga_per_kg` dihitung saat runtime: `nilai_rp / (volume_ton × 1.000)`.

Pendekatan ini memangkas ukuran dari ±53 MB (JSON objek biasa) menjadi ±8 MB, tanpa
dependensi native. `src/lib/dataService.ts` mendekode struktur ini menjadi objek analitik.

### Catatan penting dari pipeline pembersihan

- **Deteksi header & delimiter**, parsing angka Indonesia (`1.234,56` → `1234.56`), dan
  normalisasi satuan (nilai `Rp 000` dikali 1.000 menjadi Rupiah penuh).
- **Normalisasi wilayah**: 38 provinsi, termasuk 4 provinsi pemekaran Papua; alias seperti
  `DI YOGYAKARTA`, `KEP. BANGKA BELITUNG`, dan `JAKARTA RAYA` dipetakan ke nama baku.
- **Inferensi matra**: 5.722 baris budidaya yang matra-nya kosong diisi dari
  `Jenis Pembesaran` (Laut/Payau/Tawar).
- **Pembersihan baris**: 11 baris provisi bertanda `2026**` dibuang; 1 duplikat digabung.
- **Koreksi nilai 2017–2018**: seri nilai budidaya 2017–2018 lebih kecil 1.000× dari seri
  2019+ (harga implisit ~Rp 20/kg vs ~Rp 20.000/kg). Nilai dikalikan 1.000 agar konsisten
  dengan Rupiah penuh. Ini **bukan** angka dummy dan tercatat di `audit.json`.

Audit lengkap tersedia di `frontend/src/data/audit.json` dan ditampilkan pada halaman
Explorer.

---

## 7. Catatan Data & Keterbatasan

- **Cakupan tahun tidak seragam.** Budi Daya tersedia 2017–2025; Tangkap Perairan Darat
  2019–2025; Tangkap Laut 2021–2025. Tahun 2017–2018 hanya berisi budidaya. Tren dan
  benchmark menandai tahun parsial.
- **Baris 2026 dibuang.** Ekspor berisi 11 baris provisi bertanda `2026**`; baris tersebut
  bukan data final dan tidak dipakai.
- **Koreksi 2017–2018.** Angka 2017–2018 perlu dibaca sebagai estimasi konsisten, bukan
  angka resmi terverifikasi.
- **Harga per kg adalah turunan**, dihitung `nilai_rp / (volume_ton × 1.000)`, bukan harga
  resmi KKP. Harga hanya dihitung untuk baris bervolume > 0.
- **Kab/kota kosong.** 843 baris tidak memiliki nama kabupaten/kota; baris tetap dipakai
  pada agregasi provinsi, dan kolom kab/kota tampil `—` di Explorer.
- **Tidak ada geometri kabupaten.** Drill-down kabupaten/kota ditampilkan sebagai tabel
  peringkat, bukan peta.
- **Jenis ikan hanya untuk Tangkap Laut.** Dataset lain memakai `kelompok_ikan` sebagai
  `komoditas`; UI menyesuaikan (`has_species_detail`).
- **Baris bervolume nol** (470) dipertahankan agar total baris dan audit transparan; baris
  ini tidak menambah volume/nilai dan tidak dipakai pada statistik harga.

---

## 8. Verifikasi

Sudah dijalankan pada repositori ini:

```bash
cd frontend
npx tsc --noEmit     # bersih
npm run build        # bersih, semua route ter-generate
```

Kesesuaian API juga diuji dengan membandingkan seluruh respons endpoint utama terhadap
implementasi FastAPI sebelumnya untuk banyak kombinasi filter (tahun tunggal, `all`,
provinsi, kabupaten, kelompok, jenis ikan, kombinasi kosong, pencarian, sorting, dan
paginasi). Struktur dan nilai respons identik, kecuali urutan tie-break kosmetik pada
beberapa baris dengan nilai yang sama, serta representasi angka pada CSV yang mengikuti
format JavaScript (mis. `3615574050000` alih-alih `3615574050000.0`); nilainya sama.

Uji manual: keenam halaman merender tanpa error, peta menampilkan 38 path provinsi, klik
peta mengisi filter dan URL, klik ulang melepas filter, pergantian tahun/metrik memperbarui
data, kombinasi filter kosong menampilkan empty state, reset mengembalikan tahun default,
dan ekspor CSV mengikuti filter aktif.

---

## 9. Lisensi & Atribusi Data

- Data produksi: Portal Data Kementerian Kelautan dan Perikanan (KKP). Hak dan ketentuan
  penggunaan data mengikuti sumber aslinya.
- Batas wilayah: GeoJSON 38 provinsi dari
  [`denyherianto/indonesia-geojson-topojson-maps-with-38-provinces`](https://github.com/denyherianto/indonesia-geojson-topojson-maps-with-38-provinces),
  lisensi **CC BY 4.0**. Salinan atribusi ada di `frontend/public/geo/NOTICE.md`.
- Kode dashboard ini disediakan untuk kebutuhan internal/analitik; sesuaikan lisensi proyek
  dengan kebijakan organisasi Anda.
