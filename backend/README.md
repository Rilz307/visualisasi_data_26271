# Backend — KKP Fisheries Intelligence API

FastAPI + Pandas. Baca ringkasan arsitektur, catatan data, dan daftar endpoint lengkap di
[`../README.md`](../README.md).

## Menjalankan

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# CSV mentah -> data/processed/kkp_clean.parquet + audit_report.json
.venv/bin/python run_etl.py

# API
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health: <http://127.0.0.1:8000/api/health>
- Swagger: <http://127.0.0.1:8000/docs>

API memuat Parquet sekali saat startup dan menyimpan cache hasil agregasi di memori. Jika
Parquet belum ada, ETL dijalankan otomatis.

## Layout

```
app/api/routes/       endpoint metadata, overview, sub-sector, commodities,
                      regional, deep-dive, explorer, export
app/core/config.py    path data, prefix API, CORS, default year
app/etl/cleaner.py    parsing CSV, normalisasi, audit
app/models/schemas.py kontrak Pydantic v2
app/services/analytics.py  filter, agregasi, insight, cache
tests/                smoke test pipeline & analytics
```

## Data

- Input: `data/raw/*.csv` (3 ekspor KKP, jangan diubah).
- Output: `data/processed/kkp_clean.parquet`, `data/processed/audit_report.json`.
- Tidak ada data dummy/fallback. Filter kosong menghasilkan array kosong dan
  `scope.row_count = 0`.

## Filter API

Semua endpoint analitik menerima `tahun` (`2025` default, `2017`–`2025`, atau `all`) dan
filter opsional `provinsi`, `kabupaten`, `jenis_usaha`, `sub_sector`, `matra`, `kelompok`,
`jenis_ikan`. Nilai ganda dipisahkan `|` (atau koma).

## Uji cepat

```bash
curl "http://127.0.0.1:8000/api/overview?tahun=2025"
curl "http://127.0.0.1:8000/api/deep-dive?tahun=all&group_by=provinsi"
```

Smoke test Python (tanpa server):

```bash
.venv/bin/python -m unittest discover -s tests -v
```
