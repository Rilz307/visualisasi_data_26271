# Dataset JSON

Folder ini berisi dataset KKP yang sudah dibersihkan dan diekspor dari pipeline ETL.
File JSON dibundel oleh Next.js dan dibaca oleh `src/lib/dataService.ts`.

## File

| File | Isi |
| --- | --- |
| `kkp/2017.json` … `kkp/2025.json` | Satu file per tahun, total ±8 MB untuk 158.262 baris |
| `audit.json` | Laporan audit kualitas data dan pipeline pembersihan |

## Format per tahun

```json
{
  "tahun": 2025,
  "columns": ["provinsi", "kabupaten_kota", "jenis_usaha", "..."],
  "dimensions": {
    "provinsi": ["", "ACEH", "BALI", "..."],
    "kabupaten_kota": ["", "KOTA BANDA ACEH", "..."]
  },
  "rows": [[0, 0, 0, 5, 2, 0, 0, 0, 1, 0, 1, 123.45, 6789000.0, 1]]
}
```

- `columns` berisi 11 dimensi dengan urutan tetap.
- `dimensions[kolom]` adalah kamus nilai unik.
- Setiap elemen `rows` diawali indeks untuk tiap dimensi, diikuti:
  1. `volume_ton`
  2. `nilai_rp` (Rupiah penuh)
  3. `row_count` (jumlah baris mentah yang digabung)
- `harga_per_kg` **tidak** disimpan; nilainya dihitung saat runtime
  `nilai_rp / (volume_ton × 1.000)`.

## Mengubah dataset

Jika sumber data KKP diperbarui, hasilkan ulang file dengan struktur di atas. Jangan
menambahkan fallback atau angka sintetis. `dataService.ts` mengimpor kesembilan file secara
statis; jika tahun baru ditambahkan, tambahkan juga import dan entri pada `DATASET_FILES`.
