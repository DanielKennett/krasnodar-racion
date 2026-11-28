"""Branch-specific observations for Пятёрочка. Import one local JSON snapshot with
python retail_five.py --branch E427 --import-file <path>.

priceKop is the unconditional price for an entire pack or for one kilogram.
gramsPerPack and stepGrams describe what this branch will sell. Optional kcal
and macros are the values on the product label per 100 g. A snapshot replaces
the previous observation for exactly one branch; it never claims live stock.
"""

import argparse
import json
import math
import os
import re
import tempfile
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
SNAPSHOT_DIR = ROOT / "retail-data"
REFERENCE_PATH = SNAPSHOT_DIR / "five-reference.json"
CATALOG_URL = "https://5ka.ru/catalog/"
PARTNER_URL = "https://kuper.ru/?city_name=krasnodar"
_write_lock = Lock()


def _reference():
    return json.loads(REFERENCE_PATH.read_text(encoding="utf-8"))


def branches():
    return _reference()["branches"]


def _point(branch, reference):
    for item in reference["branches"]:
        if item["id"] == branch:
            return item
    raise ValueError("Неизвестный магазин «Пятёрочка» в Краснодаре.")


def _timestamp(value):
    if not isinstance(value, str):
        raise ValueError("Укажите время проверки цен с часовым поясом.")
    try:
        stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise ValueError("Укажите время проверки цен в формате ISO 8601.") from None
    if stamp.utcoffset() is None or stamp > datetime.now(timezone.utc):
        raise ValueError("Время проверки должно включать часовой пояс и быть в прошлом.")
    return stamp


def _text(value, field):
    if not isinstance(value, str) or not value.strip() or len(value) > 500:
        raise ValueError(f"Проверьте поле {field}.")
    return value.strip()


def _url(value):
    value = _text(value, "url")
    parsed = urlsplit(value)
    host = parsed.hostname or ""
    if (parsed.scheme != "https" or parsed.username is not None or parsed.password is not None
            or parsed.port not in (None, 443) or "\\" in value
            or not any(host == domain or host.endswith("." + domain) for domain in ("5ka.ru", "kuper.ru"))
            or any(ord(char) <= 32 for char in value)):
        raise ValueError("Укажите публичную ссылку на «Пятёрочку» или «Купер».")
    # Preserve public item/branch paths without tracking parameters or fragments.
    return parsed._replace(query="", fragment="").geturl()


def _positive_integer(row, field):
    value = row.get(field)
    if type(value) is not int or value <= 0:
        raise ValueError(f"Укажите целое положительное значение {field}.")
    return value


@lru_cache(maxsize=1)
def _ingredient_ids():
    # Shared identifier namespace only; prices and weights come from this branch.
    source = (ROOT / "dist" / "vkusvill-products.js").read_text(encoding="utf-8")
    return frozenset(re.findall(r"^\s{2}([A-Za-z][A-Za-z0-9]*):\s*\{", source, re.M))


def _label_number(value):
    if type(value) not in (int, float) or not 0 <= value <= 10000 or not math.isfinite(value):
        raise ValueError("Укажите числовое значение пищевой ценности с упаковки на 100 г.")
    return value


def _offer(promo, row):
    if not isinstance(promo, dict) or promo.get("kind") not in ("public", "card", "quantity", "card-quantity"):
        raise ValueError("Укажите вид скидки.")
    base = _positive_integer(promo, "regularPriceKop")
    sale = _positive_integer(promo, "salePriceKop")
    kind = promo["kind"]
    if base <= sale or row["priceKop"] != (sale if kind == "public" else base):
        raise ValueError("Проверьте обычную, акционную и безусловную цены.")
    result = dict(kind=kind, regularPriceKop=base, salePriceKop=sale)
    if "quantity" in kind:
        count = _positive_integer(promo, "minPacks")
        if row["unit"] != "pack" or count < 2:
            raise ValueError("Для скидки от количества нужны две или более упаковки.")
        result["minPacks"] = count
    elif promo.get("minPacks") is not None:
        raise ValueError("Для этого вида скидки нельзя указать порог количества.")
    if promo.get("validUntil") is not None:
        value = _text(promo["validUntil"], "validUntil")
        stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if stamp.utcoffset() is None and not re.fullmatch(r"\d{4}-\d{2}-\d{2}",value):
            raise ValueError("Укажите дату или время окончания скидки с часовым поясом.")
        result["validUntil"] = value
    return result


def _product(row):
    if not isinstance(row, dict):
        raise ValueError("Строка товара должна быть объектом.")
    sku = _text(row.get("id"), "id")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,79}", sku):
        raise ValueError("Проверьте артикул товара.")
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", sku):
        raise ValueError("Проверьте артикул товара.")
    name = _text(row.get("name"), "name")
    url = _url(row.get("url"))
    canonical_sku = re.search(r"/product/[^/]+--(\d+)/?$", urlsplit(url).path)
    if canonical_sku and sku != canonical_sku[1]:
        raise ValueError(f"Артикул товара «{name}» отличается от артикула в ссылке.")
    if row.get("conditional") or row.get("priceCondition"):
        raise ValueError(f"Для «{name}» укажите цену без условий карты или акции.")
    availability = row.get("available")
    if availability is not None and type(availability) is not bool:
        raise ValueError(f"Проверьте наличие «{name}».")
    result = dict(id=sku, name=name, url=url, priceKop=_positive_integer(row, "priceKop"),
                  available=availability, unit=row.get("unit"))
    if result["unit"] == "pack":
        grams = row.get("gramsPerPack")
        if type(grams) not in (int,float) or not 0 < grams <= 100000 or not math.isfinite(grams):
            raise ValueError("Укажите массу упаковки в граммах.")
        result["gramsPerPack"] = grams
    elif result["unit"] == "kg":
        result["stepGrams"] = _positive_integer(row, "stepGrams")
    else:
        raise ValueError(f"Для «{name}» укажите единицу pack или kg.")
    if row.get("ingredientId") is not None:
        ingredient = _text(row["ingredientId"], "ingredientId")
        if ingredient not in _ingredient_ids():
            raise ValueError(f"Неизвестный ингредиент {ingredient}.")
        result["ingredientId"] = ingredient
    for key in ("category", "brand", "snackKind"):
        if row.get(key) is not None:
            result[key] = _text(row[key], key)
    if "ingredientsText" in row:
        ingredients = row["ingredientsText"]
        if not isinstance(ingredients,str) or not 0 < len(ingredients) <= 5500:
            raise ValueError("Проверьте текст состава.")
        result["ingredientsText"] = ingredients
    if "promotion" in row:
        result["promotion"] = _offer(row["promotion"],result)
    if row.get("kcal") is not None:
        result["kcal"] = _label_number(row["kcal"])
    if row.get("macros") is not None:
        if not isinstance(row["macros"], dict):
            raise ValueError("Укажите белки, жиры и углеводы на 100 г.")
        result["macros"] = {key: _label_number(row["macros"].get(key))
                            for key in ("protein", "fat", "carbs")}
    return result


def _normalize(point, data):
    if not isinstance(data, dict) or data.get("store") != "five" or data.get("branch") != point["id"]:
        raise ValueError("Файл должен указывать сеть five и выбранный код магазина.")
    if data.get("address") != point["address"]:
        raise ValueError(f"Проверьте адрес магазина в файле. Ожидается {point['address']}.")
    _timestamp(data.get("checkedAt"))
    source = data.get("sourceKind", "manual")
    if source not in ("manual", "receipt", "shelf", "retailer", "partner"):
        raise ValueError("Проверьте вид источника цен.")
    rows = data.get("products")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Добавьте в файл хотя бы один проверенный ценник.")
    products = [_product(row) for row in rows]
    if len({p["id"] for p in products}) != len(products):
        raise ValueError("В файле повторяются артикулы.")
    return dict(store="five", branch=point["id"], address=point["address"], checkedAt=data["checkedAt"],
                sourceUrl=_url(data.get("sourceUrl", CATALOG_URL)), sourceKind=source, products=products)


def _path(point):
    return SNAPSHOT_DIR / f"five-{point['id']}.json"


def get_catalog(branch, *, include_saved=True):
    reference = _reference()
    point = _point(branch, reference)
    result = dict(store="five", branch=point["id"], address=point["address"], sourceUrl=CATALOG_URL,
                  branchSourceUrl=point["sourceUrl"], referenceCheckedAt=reference["referenceCheckedAt"],
                  checkedAt=None, live=False, products=[], sourceKind="none", status="unpriced",
                  productHints=[dict(row, priceKop=None, available=None) for row in reference["productHints"]],
                  cart=dict(mode="product-links", prefilled=False, catalogUrl=CATALOG_URL, partnerUrl=PARTNER_URL))
    if "operationNote" in point:
        result.update(operationNote=point["operationNote"], operationSourceUrl=point["operationSourceUrl"])
    path = _path(point)
    if include_saved and path.exists():
        result.update(_normalize(point, json.loads(path.read_text(encoding="utf-8-sig"))))
        result["status"] = "snapshot"
    return result


def save_catalog(branch, payload):
    point = _point(branch, _reference())
    snapshot = _normalize(point, payload)
    path = _path(point)
    with _write_lock:
        if path.exists():
            previous = json.loads(path.read_text(encoding="utf-8-sig"))
            if _timestamp(snapshot["checkedAt"]) < _timestamp(previous.get("checkedAt")):
                raise ValueError("Для этого магазина уже есть более свежие цены.")
        SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
        temp_path = None
        try:
            with tempfile.NamedTemporaryFile(mode="w", dir=SNAPSHOT_DIR, encoding="utf-8", delete=False) as output:
                temp_path = Path(output.name)
                json.dump(snapshot, output, ensure_ascii=False, indent=2, allow_nan=False)
                output.flush()
                os.fsync(output.fileno())
            os.replace(temp_path, path)
        finally:
            if temp_path is not None:
                temp_path.unlink(missing_ok=True)
        return get_catalog(branch)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Локальные цены краснодарских магазинов «Пятёрочка»")
    parser.add_argument("--branch", default="E427")
    parser.add_argument("--branches", action="store_true")
    parser.add_argument("--import-file", type=Path, metavar="FILE")
    args = parser.parse_args()
    try:
        if args.import_file:
            value = save_catalog(args.branch, json.loads(args.import_file.read_text(encoding="utf-8-sig")))
        else:
            value = branches() if args.branches else get_catalog(args.branch)
    except (ValueError, OSError) as error:
        parser.exit(2, f"{error}\n")
    print(json.dumps(value, ensure_ascii=False, indent=2))
