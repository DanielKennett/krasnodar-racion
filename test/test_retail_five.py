import copy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import retail_five as five


class FiveCatalogTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        override = patch.object(five, "SNAPSHOT_DIR", Path(temp.name))
        override.start()
        self.addCleanup(override.stop)
        self.point = next(point for point in five.branches() if point["id"] == "J374")
        self.template = five.get_catalog(self.point["id"])["productHints"]
        pilaf = next(row for row in self.template if row.get("ingredientId") == "readyPilaf")
        beet = next(row for row in self.template if row.get("ingredientId") == "beet")
        self.snapshot = {
            "store": "five", "branch": self.point["id"], "address": self.point["address"],
            "checkedAt": "2026-01-14T18:45:00+03:00", "sourceKind": "shelf",
            "sourceUrl": "https://5ka.ru/catalog/",
            "products": [dict(pilaf, priceKop=10001, available=True),
                         dict(beet, priceKop=10999, stepGrams=50, available=None)]
        }

    def test_branch_and_pack_hints_are_not_local_prices(self):
        unpriced = five.get_catalog("J374")
        self.assertEqual(self.point["id"], "J374")
        self.assertIn("Московская, 133", self.point["address"])
        self.assertIn("закрытой", unpriced["operationNote"])
        self.assertEqual(five.branches()[0]["id"], "E427")
        self.assertIn("Московская, 122", five.get_catalog("E427")["address"])
        self.assertIn("Московская, 130", five.get_catalog("34QE")["address"])
        self.assertFalse(unpriced["live"])
        self.assertEqual(unpriced["products"], [])
        self.assertIsNone(unpriced["checkedAt"])
        self.assertFalse(unpriced["cart"]["prefilled"])
        self.assertTrue(all(r["priceKop"] is None and r["available"] is None for r in self.template))
        self.assertTrue(any(r["unit"] == "kg" and "stepGrams" not in r for r in self.template))
        self.assertTrue(any(r.get("ingredientId") == "readyPilaf" and r["gramsPerPack"] == 250 and r["kcal"] == 175 for r in self.template))

    def test_roundtrip_persists_only_this_point_and_the_observed_time(self):
        imported = five.save_catalog("J374", self.snapshot)
        self.assertFalse(imported["live"])
        restored = five.get_catalog("J374")
        self.assertEqual(restored["products"], imported["products"])
        self.assertEqual(restored["checkedAt"], self.snapshot["checkedAt"])
        self.assertEqual(restored["sourceKind"], "shelf")
        self.assertIsNone(restored["products"][1]["available"])
        public = five.get_catalog("J374", include_saved=False)
        self.assertEqual(public["products"], [])
        self.assertIsNone(public["checkedAt"])
        self.assertEqual(five.get_catalog("Q098")["products"], [])
        with self.assertRaises(ValueError):
            five.get_catalog("../five-reference")

    def test_rejects_wrong_region_future_unconfirmed_and_conditioned_prices_atomically(self):
        saved = five.save_catalog("J374", self.snapshot)
        for changes in [{"store": "other"}, {"branch": "Q098"}, {"address": "Москва, ул. Московская, 133"},
                        {"checkedAt": "2000-01-01"}, {"checkedAt": "2099-01-01T00:00:00Z"}, {"checkedAt": "2001-01-01T00:00:00Z"}]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                five.save_catalog("J374", dict(self.snapshot, **changes))
        for changes in [{"priceKop": -2}, {"priceKop": 2.2}, {"available": "да"},
                        {"gramsPerPack": 0}, {"ingredientId": "notACatalogIngredient"},
                        {"url": "javascript:alert(1)"}, {"conditional": True}]:
            broken = copy.deepcopy(self.snapshot)
            broken["products"][0].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                five.save_catalog("J374", broken)
        self.assertEqual(five.get_catalog("J374")["products"], saved["products"])

    def test_weight_step_duplicate_sku_and_cross_product_link(self):
        for variant in ["step", "duplicate", "link"]:
            broken = copy.deepcopy(self.snapshot)
            if variant == "step":
                del broken["products"][1]["stepGrams"]
            elif variant == "duplicate":
                broken["products"].append(broken["products"][0])
            else:
                broken["products"][0]["url"] = broken["products"][1]["url"]
            with self.subTest(variant=variant), self.assertRaises(ValueError):
                five.save_catalog("J374", broken)

    def test_chain_snickers_has_label_only_and_imported_offer_keeps_terms(self):
        bar = next(r for r in self.template if r["id"] == "3398823")
        self.assertEqual((bar["gramsPerPack"],bar["priceKop"],bar["available"]), (50.5,None,None))
        promo = dict(kind="card-quantity", regularPriceKop=8000, salePriceKop=6500,
                     minPacks=2, validUntil="2027-01-10")
        row = five._product(dict(bar,priceKop=8000,promotion=promo))
        self.assertEqual(row["promotion"],promo)
        self.assertEqual(row["gramsPerPack"],50.5)
        with self.assertRaises(ValueError):
            five._product(dict(bar,priceKop=6500,promotion=promo))


if __name__ == "__main__":
    unittest.main()
