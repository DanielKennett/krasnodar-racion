import gzip
from io import BytesIO
import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import retail_magnit as magnit


M = "992369"
D = "992301"
SALAD = {"path": "/product/1000310526-salat", "category": "Салаты"}


def product_page(store=M, price="179.97", weighted=True, quantity=0, promo=None, badges=None, weight="0.3"):
    """Construct a minimal public Nuxt graph with an independently serialized offer."""
    nodes = []

    def add(value):
        index = len(nodes)
        nodes.append(None)
        if isinstance(value, dict):
            nodes[index] = {key: add(child) for key, child in value.items()}
        elif isinstance(value, list):
            nodes[index] = [add(child) for child in value]
        else:
            nodes[index] = value
        return index

    add({"id": "1000310526", "storeCode": store, "price": 17997, "quantity": quantity,
         "promotion": promo or {}, "badges": badges or [],
         "weighted": {"isWeighted": weighted, "unitLabel": "1кг", "unitPrice": 59990, "step": 300},
         "details": [{"name": "Состав", "value": "Огурец, крабовые палочки"}]})
    offer = {"priceCurrency": "RUB", "price": price, "availability": "https://schema.org/OutOfStock"}
    schema = {"name": "Салат Крабовый", "sku": "1000310526", "offers": offer, "weight": weight,
              "image": ["https://images-foodtech.magnit.ru/salad.webp"]}
    return (f'<title>Магнит, Краснодар, Московская улица, 142</title>'
            f'<script id="__NUXT_DATA__">{json.dumps(nodes)}</script>'
            f'<script id="product-scheme">{json.dumps(schema)}</script>')


class MagnitCatalogTest(unittest.TestCase):
    def test_public_old_price_excludes_rewards_and_keeps_fractional_pack(self):
        promo = dict(isPromotion=True, oldPrice=22000, endDate="1970-01-01T00:00:00Z")
        p = magnit.parse_product(product_page(weighted=False, promo=promo, weight="0.0505",
                    badges=[{"text":"+15% с Магнит Пэй"}]), M, dict(SALAD, suggestedGrams=25))
        self.assertEqual(p["gramsPerPack"], 50.5)
        self.assertEqual(p["suggestedGrams"], 25)
        self.assertEqual(p["promotion"],dict(kind="public", regularPriceKop=22000, salePriceKop=17997))
        q = magnit.parse_product(product_page(weighted=False, promo=promo,
                    badges=[{"text":"Цена по карте"}]), M, SALAD)
        self.assertEqual(q["priceKop"], 22000)
        self.assertEqual(q["promotion"]["kind"], "card")
    def test_correct_seo_address_does_not_override_actual_product_store(self):
        with self.assertRaises(ValueError):
            magnit.parse_product(product_page(store=D), M, SALAD)
        with self.assertRaises(ValueError):
            magnit.parse_product(product_page(), D, SALAD)

    def test_schema_price_must_agree_with_store_product(self):
        with self.assertRaises(ValueError):
            magnit.parse_product(product_page(price="599.90"), M, SALAD)

    def test_address_and_image_are_from_the_requested_storefront(self):
        page = product_page()
        self.assertEqual(magnit.parse_product(page, M, SALAD)["imageUrl"],
                         "https://images-foodtech.magnit.ru/salad.webp")
        self.assertNotIn("imageUrl", magnit.parse_product(page.replace("images-foodtech.magnit.ru", "example.org"), M, SALAD))
        for other in ["Москва, Московская улица, 142", "Краснодар, Московская улица, 142/1",
                      "Краснодар, Московская улица, 24"]:
            with self.subTest(address=other), self.assertRaises(ValueError):
                magnit.parse_product(page.replace("Краснодар, Московская улица, 142", other), M, SALAD)

    def test_real_http_content_encoding_is_decoded_before_parsing(self):
        response = BytesIO(gzip.compress(product_page().encode()))
        response.headers = {"Content-Encoding": "gzip"}
        response.geturl = lambda: magnit.product_url(M, SALAD["path"])
        with patch.object(magnit, "urlopen", return_value=response):
            self.assertEqual(magnit.fetch_product(M, SALAD)["priceKop"], 59990)

    def test_weighted_item_returns_kg_price_and_real_increment(self):
        product = magnit.parse_product(product_page(), M, SALAD)
        self.assertEqual((product["priceKop"], product["stepGrams"]), (59990, 300))
        self.assertEqual(product["unit"], "kg")
        self.assertNotIn("stockGrams", product)
        self.assertFalse(product["available"])
        self.assertIn("Огурец", product["ingredientsText"])
        self.assertIsNone(magnit.parse_product(product_page(quantity=2), M, SALAD)["available"])

    def test_unknown_edible_weight_is_not_replaced_with_gross_pack_weight(self):
        normal = magnit.parse_product(product_page(weighted=False), M, SALAD)
        self.assertEqual(normal["gramsPerPack"], 300)
        self.assertEqual(normal["stockPacks"], 0)
        seed = dict(SALAD, unknownYield=True, measureNote="Масса без жидкости не указана.")
        unknown = magnit.parse_product(product_page(weighted=False), M, seed)
        self.assertNotIn("gramsPerPack", unknown)
        self.assertEqual(unknown["priceKop"], 17997)
        self.assertIn("без жидкости", unknown["measureNote"])

    def test_real_snapshots_are_separate_and_identify_the_branch_on_every_link(self):
        self.assertEqual([branch["id"] for branch in magnit.branches()], [M, D])
        for code in (M, D):
            with self.subTest(branch=code):
                snapshot = magnit._read(f"magnit-{code}.json")
                self.assertFalse(snapshot["live"])
                self.assertFalse(snapshot["cart"]["prefilled"])
                self.assertIn("/catalog?", snapshot["cart"]["catalogUrl"])
                self.assertIn(f"shopCode={code}", snapshot["readyUrl"])
                items = snapshot["products"]
                self.assertEqual(len({p["id"] for p in items}), len(items))
                self.assertGreaterEqual(len({p.get("ingredientId") for p in items}), 50)
                self.assertTrue(all(f"shopCode={code}" in p["url"] for p in items))
                self.assertTrue(all(type(p["priceKop"]) is int and p["priceKop"] > 0 for p in items))
                self.assertTrue(all(p["available"] is None or type(p["available"]) is bool for p in items))

    def test_refresh_keeps_failed_skus_dated_and_clears_unverified_stock(self):
        seeds = [dict(SALAD, path=f"/product/{i}-food") for i in range(4)]
        old = "2026-01-01T00:00:00+00:00"
        previous = magnit._catalog(M, [{"id":"3", "priceKop":300, "available":True, "stockPacks":5}], old, False)

        def fetch(branch, seed):
            sku = seed["path"].split("/")[2][0]
            if sku == "3":
                raise ValueError("Wrong store")
            return {"id":sku, "available":True, "priceKop":123}

        with patch.object(magnit, "fetch_product", side_effect=fetch):
            result = magnit.collect_catalog(M, seeds, previous)
        self.assertEqual([p["id"] for p in result["products"]], ["0", "1", "2", "3"])
        self.assertEqual(result["products"][-1], {"id":"3", "priceKop":300, "available":None, "checkedAt":old})
        self.assertEqual((result["verifiedCount"], result["trackedCount"], result["checkedAt"]), (3, 4, old))
        self.assertGreater(result["lastRefreshAt"], old)
        self.assertIn("checkedAt", result["products"][0])
        self.assertTrue(previous["products"][0]["available"])

    def test_failed_refresh_leaves_previous_snapshot_intact(self):
        with TemporaryDirectory() as directory:
            dest = Path(directory) / f"magnit-{M}.json"
            before = json.dumps(magnit._catalog(M, [], "2026-01-01T00:00:00+00:00", False)).encode()
            dest.write_bytes(before)
            for exc in [ValueError("bad markup"), HTTPError("https://magnit.ru/", 429, "Slow down", {}, None)]:
                with self.subTest(error=exc), patch.object(magnit, "fetch_product", side_effect=exc):
                    with self.assertRaises(magnit.CatalogRefreshError):
                        magnit.write_snapshot(M, [SALAD], dest)
                    self.assertEqual(dest.read_bytes(), before)

    def test_stale_cache_returns_dated_report_while_refresh_is_in_progress(self):
        with patch.dict(magnit._cache, {M: (0, {"live": True, "checkedAt": "old"})}, clear=True), \
                patch.object(magnit, "_pending", {M}), patch.object(magnit.time, "monotonic", return_value=10000):
            result = magnit.get_catalog(M)
            self.assertEqual(result, {"live": False, "checkedAt": "old"})
            self.assertTrue(magnit._cache[M][1]["live"])
        with self.assertRaises(ValueError):
            magnit.get_catalog("other")


if __name__ == "__main__":
    unittest.main()
