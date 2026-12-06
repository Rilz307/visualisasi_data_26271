# Frontend — KKP Insight

Next.js 16 App Router + TypeScript + Tailwind 4 + Plotly + TanStack Table + Zustand + SWR.

Panduan lengkap ada di [`../README.md`](../README.md).

## Menjalankan

```bash
npm install
cp .env.local.example .env.local    # default memakai rewrite ke 127.0.0.1:8000
npm run dev                         # http://localhost:3000
```

Build produksi:

```bash
npm run build
npm start
```

Backend harus berjalan di `http://127.0.0.1:8000` (atau ubah `BACKEND_URL` di
`.env.local`). Rewrite `/backend-api/*` → `*/api/*` diatur di `next.config.ts`.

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
  (`components/charts/indonesia-map.tsx`), sehingga responsif, ringan, dan tidak bergantung
  pada tile peta eksternal. Skala warna memakai log10 karena produksi sangat timpang.
- Filter global disimpan di Zustand (`store/filterStore.ts`) dan disinkronkan ke URL oleh
  `components/providers.tsx`. Nilai filter ganda memakai pemisah `|`.
- Semua respons API divalidasi dengan Zod (`lib/schemas.ts`) sebelum dirender.
- Peta memakai GeoJSON lokal `public/geo/indonesia-38-provinces.geojson` dengan atribusi
  CC BY 4.0 di `public/geo/NOTICE.md`.
- Tidak ada data dummy; empty state dan error state ditangani eksplisit.

## Verifikasi

```bash
npm run build     # TypeScript + build produksi
```

Uji manual: peta 38 provinsi, klik provinsi (filter + URL), klik ulang (lepas filter),
ganti tahun/metrik, kombinasi filter kosong, reset, ekspor CSV di Explorer.
