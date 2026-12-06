# Frontend — KKP Insight

Next.js 16 App Router Full-Stack (UI + API Route Handlers) dengan TypeScript, Tailwind 4,
Plotly, TanStack Table, Zustand, SWR, dan Zod.

Panduan lengkap ada di [`../README.md`](../README.md).

## Menjalankan

```bash
npm install
npm run dev       # http://localhost:3000
```

Tidak perlu environment variable, server backend, atau database.

Build produksi:

```bash
npm run build
npm start
```

## Struktur penting

- `src/app/api/...` — Route Handlers yang menggantikan seluruh endpoint backend lama.
- `src/lib/dataService.ts` — mesin analitik server-side (filter, agregasi, ranking,
  Gini/HHI, Lorenz, kuadran, heatmap, outlier, insight, paginasi, CSV).
- `src/data/kkp/*.json` — dataset bersih per tahun (dictionary-encoded, ±8 MB total).
- `src/data/audit.json` — laporan audit kualitas data.
- `src/lib/api.ts` — client fetch ke `/api` lokal.
- `src/lib/schemas.ts` — validasi Zod untuk semua respons.
- `src/store/filterStore.ts` — filter global Zustand + sinkronisasi URL.

## Halaman

- `/` Executive Overview
- `/sub-sector` Sub-Sektor & Struktur Produksi
- `/commodities` Intelijen Komoditas
- `/regional` Performa Wilayah & Drill-Down
- `/deep-dive` Volume vs Nilai Ekonomi
- `/explorer` Data Explorer & Quality Audit

## Catatan teknis

- Plotly diimpor client-only melalui `components/charts/plotly-chart.tsx` agar tidak
  dievaluasi saat SSR.
- Peta choropleth 38 provinsi dirender sebagai SVG lokal dengan proyeksi Mercator
  (`components/charts/indonesia-map.tsx`), sehingga ringan dan tidak bergantung pada tile
  peta eksternal. Skala warna memakai log10 karena produksi sangat timpang.
- Filter global disimpan di Zustand dan disinkronkan ke URL oleh `components/providers.tsx`.
  Nilai filter ganda memakai pemisah `|`.
- Semua respons API divalidasi dengan Zod sebelum dirender.
- Tidak ada data dummy; empty state dan error state ditangani eksplisit.

## Deploy

Deploy ke Vercel dengan **Root Directory `frontend`**. Tidak ada environment variable yang
wajib diisi. Lihat tombol dan instruksi satu klik di README utama.
