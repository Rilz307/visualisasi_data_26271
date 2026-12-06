"""Smoke tests for the cleaned dataset and analytics service.

Run from the backend directory:
    .venv/bin/python -m unittest discover -s tests -v
"""

from __future__ import annotations

import unittest

from app.services.analytics import FilterSpec, store


class DatasetTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.df = store.load()

    def test_dataset_shape_and_coverage(self) -> None:
        self.assertEqual(len(self.df), 158_262)
        self.assertEqual(self.df["provinsi"].nunique(), 38)
        self.assertEqual(sorted(self.df["tahun"].unique().tolist()), list(range(2017, 2026)))
        self.assertFalse(self.df["provinsi"].eq("").any())

    def test_audit_matches_dataset(self) -> None:
        audit = store.audit
        self.assertEqual(audit["clean_rows"], len(self.df))
        self.assertEqual(audit["raw_rows"], 158_290)
        self.assertEqual(audit["checks"]["missing_matra_rows"], 0)
        self.assertEqual(len(audit["files"]), 3)


class OverviewTest(unittest.TestCase):
    def test_default_year_totals(self) -> None:
        response = store.overview(FilterSpec(tahun=2025))
        self.assertEqual(response.scope.row_count, 33_032)
        self.assertAlmostEqual(response.kpis.total_volume_ton, 22_965_567.33, places=2)
        self.assertGreater(response.kpis.total_nilai_rp, 0)
        self.assertEqual(len(response.map), 38)
        shares = sum(item.share_volume for item in response.composition.jenis_usaha)
        self.assertAlmostEqual(shares, 1.0, places=5)

    def test_all_years(self) -> None:
        response = store.overview(FilterSpec(tahun=None))
        self.assertEqual(response.scope.row_count, 158_262)
        self.assertEqual(response.scope.year_range, list(range(2017, 2026)))

    def test_empty_filter_is_explicit(self) -> None:
        spec = FilterSpec(tahun=2025, jenis_usaha=("Tangkap Laut",), matra=("Tawar",))
        response = store.overview(spec)
        self.assertEqual(response.scope.row_count, 0)
        self.assertEqual(response.map, [])
        self.assertEqual(response.kpis.total_volume_ton, 0)


class ExplorerTest(unittest.TestCase):
    def test_pagination_search_sort(self) -> None:
        spec = FilterSpec(tahun=2025)
        first = store.explorer(spec, page=1, page_size=10)
        second = store.explorer(spec, page=2, page_size=10)
        self.assertEqual(first.total, 33_032)
        self.assertEqual(len(first.rows), 10)
        self.assertTrue(set(r.komoditas for r in first.rows).isdisjoint(
            set(r.komoditas for r in second.rows)
        ) or first.rows != second.rows)

        filtered = store.explorer(spec, search="udang", sorting="nilai_rp:desc", page_size=5)
        self.assertGreater(filtered.total, 0)
        values = [row.nilai_rp for row in filtered.rows]
        self.assertEqual(values, sorted(values, reverse=True))

    def test_csv_export(self) -> None:
        csv_text = store.export_csv(FilterSpec(tahun=2025, provinsi=("SULAWESI SELATAN",)))
        lines = csv_text.splitlines()
        self.assertGreater(len(lines), 100)
        self.assertIn("Tahun", lines[0])
        self.assertIn("Provinsi", lines[0])


class OtherPagesTest(unittest.TestCase):
    def test_regional_gini_and_ranking(self) -> None:
        response = store.regional(FilterSpec(tahun=2025))
        self.assertEqual(len(response.map), 38)
        self.assertEqual(len(response.provinces), 38)
        self.assertGreater(response.disparity.volume.gini, 0)
        self.assertGreater(response.disparity.volume.hhi, 0)

    def test_deep_dive_quadrants(self) -> None:
        response = store.deep_dive(FilterSpec(tahun=2025))
        self.assertEqual(len(response.quadrants), 4)
        self.assertGreater(len(response.scatter), 0)
        total_share = sum(item.share_volume for item in response.quadrants)
        self.assertGreater(total_share, 0.9)
        self.assertLessEqual(total_share, 1.0)

    def test_subsector_trend_and_commodities(self) -> None:
        subsector = store.sub_sector(FilterSpec(tahun=None))
        self.assertEqual(len(subsector.trend_totals), 9)
        self.assertGreater(len(subsector.trend), 0)
        commodities = store.commodities(FilterSpec(tahun=2025))
        self.assertGreater(len(commodities.treemap), 0)
        self.assertGreater(len(commodities.top_volume), 0)


if __name__ == "__main__":
    unittest.main()
