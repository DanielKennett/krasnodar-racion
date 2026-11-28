"""Public Magnit storefront for two explicitly selected Krasnodar branches."""

from concurrent.futures import ThreadPoolExecutor
from collections import Counter
from copy import deepcopy
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import gzip
from http.client import HTTPException
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
import threading
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import urlsplit


DATA = Path(__file__).resolve().parent / "retail-data"
ORIGIN = "https://magnit.ru"
BRANCHES = {
    "992369": ("Магнит Семейный", "Краснодар, ул. Московская, 142", "Московская", "142"),
    "992301": ("Магнит Экстра", "Краснодар, ул. Дзержинского, 42", "Дзержинского", "42"),
}
SOURCE_PATH = "/product/2400010295-maslo_podsolnechnoe_sloboda_rafinirovannoe_1l"


def product_url(branch, path):
    if branch not in BRANCHES or not re.fullmatch(r"/product/\d+-[\w-]+", path, re.ASCII):
        raise ValueError("Некорректная карточка Магнита")
    return f"{ORIGIN}{path}?shopCode={branch}&shopType=2"


def branches():
    return [{"id": code, "label": row[0], "address": row[1],
             "sourceUrl": product_url(code, SOURCE_PATH)} for code, row in BRANCHES.items()]


class _StorePage(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.active = None
        self.fields = {}

    def handle_starttag(self, tag, attrs):
        identifier = dict(attrs).get("id")
        if tag == "title" or (tag == "script" and identifier in {"__NUXT_DATA__", "product-scheme"}):
            self.active = identifier if tag == "script" else "title"
            self.fields[self.active] = []

    def handle_endtag(self, tag):
        if tag in {"title", "script"}:
            self.active = None

    def handle_data(self, data):
        if self.active is not None:
            self.fields[self.active].append(data)

    def value(self, key):
        return "".join(self.fields.get(key, []))


def _number(value):
    try:
        number = Decimal(str(value).replace(",", "."))
    except (ValueError, InvalidOperation):
        return None
    return number if number.is_finite() else None


def _unpack(nodes, index):
    if index < 0:
        return None
    value = nodes[index]
    if isinstance(value, dict):
        return {key: _unpack(nodes, item) for key, item in value.items()}
    if isinstance(value, list):
        return [_unpack(nodes, item) for item in value if isinstance(item, int)]
    return value


def _apply_promotion(result, promo, badges, weighted):
    old = promo.get("oldPrice")
    if not promo.get("isPromotion") or type(old) is not int or old <= 0:
        return
    if weighted.get("isWeighted"):
        shelf = weighted.get("shelfWeight")
        # The crossed-out price is the displayed shelf portion, not a kg.
        # Only convert when the result is an exact number of kopecks per kg.
        if type(shelf) is not int or shelf <= 0 or old * 1000 % shelf:
            return
        old = old * 1000 // shelf
    sale = result["priceKop"]
    if old <= sale:
        return
    offer = {"kind": "public", "regularPriceKop": old, "salePriceKop": sale}
    neutral = {"финальная цена", "суперцена", "только у нас", "разные производители",
               "создали для вас", "разные сорта", "разный дизайн"}
    for badge in badges:
        label = (badge.get("text") or "").strip().lower()
        if label in neutral or not label:
            continue
        # Loyalty points never reduce the amount due at checkout.
        if label.startswith("+") and re.search(r"премиум|магнит пэй|бонус", label):
            continue
        if label in {"цена по карте", "цена по карте магнит", "цена по карте магнит плюс"}:
            offer["kind"] = "card"
        else:
            # No supported cash-price terms for this badge.
            result["priceKop"] = old
            return
    end = promo.get("endDate")
    if isinstance(end, str) and not end.startswith("1970-"):
        try:
            if datetime.fromisoformat(end.replace("Z", "+00:00")).utcoffset() is not None:
                offer["validUntil"] = end
        except ValueError:
            pass
    result["promotion"] = offer
    if offer["kind"] != "public":
        result["priceKop"] = old


def parse_product(html, branch, seed):
    """Reject branch/price mismatches even when SEO chose the requested address."""
    page = _StorePage()
    page.feed(html)
    street, house = BRANCHES[branch][2:]
    title = page.value("title")
    address = title.rsplit("|", 1)[-1]
    street_house = rf"\b{street}\b\s*(?:улица|ул\.?)?\s*,?\s*(?:д(?:ом)?\.?\s*)?{house}\s*$"
    if not re.search(r"\bКраснодар\b", address, re.I) or not re.search(street_house, address, re.I):
        raise ValueError("Витрина вернула другой адрес")
    nodes = json.loads(page.value("__NUXT_DATA__"))
    schema = json.loads(page.value("product-scheme"))
    sku = seed["path"].split("/product/")[1].split("-")[0]
    detail = next((item for item in nodes if isinstance(item, dict)
                   and {"id", "storeCode", "weighted", "price", "details"} <= item.keys()
                   and str(nodes[item["id"]]) == sku), None)
    if not detail or str(nodes[detail["storeCode"]]) != branch or str(schema.get("sku")) != sku:
        raise ValueError("У товара другой артикул или магазин")
    offers = schema.get("offers", {})
    price = _number(offers.get("price"))
    cents = nodes[detail["price"]]
    if offers.get("priceCurrency") != "RUB" or not price or price <= 0 or type(cents) is not int or price * 100 != cents:
        raise ValueError("Цена за позицию не подтверждена")
    availability = offers.get("availability", "").rsplit("/", 1)[-1]
    available = {"InStock": True, "OutOfStock": False, "SoldOut": False}.get(availability)
    quantity = _unpack(nodes, detail["quantity"]) if "quantity" in detail else None
    if quantity is not None and (type(quantity) not in (int, float) or quantity < 0 or (quantity > 0) != available):
        available = None
    if available and "isMissing" in detail and _unpack(nodes, detail["isMissing"]) is True:
        available = None
    result = {"id": sku, "name": schema["name"], "unit": "pack", "priceKop": int(cents),
              "url": product_url(branch, seed["path"]), "available": available}
    images = schema.get("image", [])
    for image in [images] if isinstance(images, str) else images or []:
        if isinstance(image, str) and image.startswith("https://images-foodtech.magnit.ru/"):
            result["imageUrl"] = image
            break
    for key in ("category", "ingredientId", "brand", "snackKind", "suggestedGrams"):
        if key in seed:
            result[key] = seed[key]
    weighted = _unpack(nodes, detail["weighted"]) or {}
    if weighted.get("isWeighted"):
        per_kg = weighted.get("unitPrice")
        step = weighted.get("step")
        if (weighted.get("unitLabel") not in {"1кг", "1 кг"} or type(per_kg) is not int or per_kg <= 0
                or type(step) is not int or step <= 0):
            raise ValueError("У весового товара не подтверждены цена за кг и шаг")
        result.update(unit="kg", priceKop=int(per_kg), stepGrams=int(step))
    else:
        # A non-weighted SKU is sold as one unit. Weighted stock has no explicit
        # unit in this field, so it cannot establish how many grams can be bought.
        if type(quantity) is int and quantity >= 0 and available is not None:
            result["stockPacks"] = quantity
        kg = _number(schema.get("weight"))
        if kg and kg > 0:
            grams = kg * 1000
            result["gramsPerPack"] = int(grams) if grams == int(grams) else float(grams)
        if seed.get("edibleGrams"):
            result["gramsPerPack"] = seed["edibleGrams"]
        if seed.get("measureNote"):
            result["measureNote"] = seed["measureNote"]
        if seed.get("measureSource"):
            result["measureSource"] = seed["measureSource"]
        if seed.get("unknownYield"):
            result.pop("gramsPerPack", None)
    if "promotion" in detail:
        promo = _unpack(nodes, detail["promotion"]) or {}
        badges = _unpack(nodes, detail["badges"]) if "badges" in detail else []
        _apply_promotion(result, promo, badges or [], weighted)
    for section in _unpack(nodes, detail["details"]) or []:
        if section.get("name") == "Состав" and isinstance(section.get("value"), str):
            result["ingredientsText"] = section["value"]
        if section.get("type") != "nutritionFactsType" or "100" not in section.get("name", ""):
            continue
        facts = {item["name"]: _number(item.get("value")) for item in section.get("parameters", [])}
        if facts.get("Ккал") is not None:
            result["kcal"] = float(facts["Ккал"])
        names = {"protein": "Белки", "fat": "Жиры", "carbs": "Углеводы"}
        if all(facts.get(key) is not None for key in names.values()):
            result["macros"] = {key: float(facts[name]) for key, name in names.items()}
    return result


def fetch_product(branch, seed):
    url = product_url(branch, seed["path"])
    # shopCode is the same non-authenticated store preference the storefront sets.
    request = Request(url, headers={"Cookie": f"shopCode={branch}", "Accept": "text/html",
                                    "Cache-Control": "no-cache",
                                    "Accept-Encoding": "gzip, identity"})
    with urlopen(request, timeout=10) as response:
        final = urlsplit(response.geturl())
        if final.scheme != "https" or final.netloc != "magnit.ru":
            raise ValueError("Страница перенаправлена с сайта Магнита")
        if response.headers.get("Content-Encoding", "").lower() == "gzip":
            with gzip.GzipFile(fileobj=response) as expanded:
                raw = expanded.read(4_000_001)
        else:
            raw = response.read(4_000_001)
    if len(raw) > 4_000_000:
        raise ValueError("Слишком большая страница товара")
    return parse_product(raw.decode("utf-8"), branch, seed)


def _catalog(branch, products, checked, live):
    catalog_url = f"{ORIGIN}/catalog?shopCode={branch}&shopType=2"
    return {"store": "magnit", "branch": branch, "address": BRANCHES[branch][1],
            "checkedAt": checked, "products": products, "sourceUrl": product_url(branch, SOURCE_PATH),
            "catalogUrl": catalog_url,
            "readyUrl": f"{ORIGIN}/catalog/65055-testmmgotovaya_eda?shopCode={branch}&shopType=2",
            "cart": {"mode": "product-links", "prefilled": False, "catalogUrl": catalog_url,
                     "note": "При переходе проверьте выбранный адрес магазина в Магните."},
            "live": live}


def _read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


_guard = threading.Lock()
_cache = {}
_pending = set()
_attempt = {}


class CatalogRefreshError(RuntimeError):
    """The previous branch snapshot must remain intact."""


def _utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def collect_catalog(branch, seeds, previous):
    if previous.get("branch") != branch or previous.get("address") != BRANCHES[branch][1] or previous.get("store") != "magnit":
        raise ValueError("Предыдущий снимок относится к другому магазину")
    ids = []
    for seed in seeds:
        product_url(branch, seed["path"])
        ids.append(seed["path"].split("/product/")[1].split("-")[0])
    if not ids or len(ids) != len(set(ids)):
        raise ValueError("Нужен список уникальных артикулов")
    stopped = threading.Event()

    def read_one(seed):
        if stopped.is_set():
            return None, "не запрашивался"
        try:
            product = fetch_product(branch, seed)
            return dict(product, checkedAt=_utc_now()), None
        except HTTPError as exc:
            if exc.code in (401, 403, 429):
                stopped.set()
            return None, f"HTTP {exc.code}"
        except (ValueError, OSError, HTTPException, EOFError, KeyError, TypeError, IndexError, RecursionError) as exc:
            return None, type(exc).__name__

    with ThreadPoolExecutor(max_workers=3) as workers:
        results = list(workers.map(read_one, seeds))
    failures = Counter(error for _, error in results if error)
    verified = len(seeds) - sum(failures.values())
    if stopped.is_set() or verified < len(seeds) * 0.70:
        raise CatalogRefreshError(f"{branch}: сверено {verified}/{len(seeds)}; {dict(failures)}")

    prior = {p["id"]: p for p in previous["products"]}
    products = []
    for sku, (product, _) in zip(ids, results):
        if product is None:
            if sku not in prior:
                continue
            old = prior[sku]
            product = dict(old, checkedAt=old.get("checkedAt") or previous["checkedAt"], available=None)
            product.pop("stockPacks", None)
            product.pop("stockGrams", None)
        products.append(product)
    # Older clients use the catalog date for every price they display.
    oldest = min((p["checkedAt"] for p in products), key=datetime.fromisoformat)
    catalog = _catalog(branch, products, oldest, True)
    catalog.update(lastRefreshAt=_utc_now(), verifiedCount=verified, trackedCount=len(seeds),
                   partial=verified < len(seeds))
    return catalog


def write_snapshot(branch, seeds, destination):
    previous = json.loads(destination.read_text(encoding="utf-8"))
    data = collect_catalog(branch, seeds, previous)
    data["live"] = False
    tmp = NamedTemporaryFile(dir=destination.parent, delete=False, mode="w", encoding="utf-8", newline="\n")
    staged = Path(tmp.name)
    try:
        with tmp:
            json.dump(data, tmp, ensure_ascii=False, indent=2, allow_nan=False)
            tmp.write("\n")
        staged.replace(destination)
    finally:
        staged.unlink(missing_ok=True)
    return data


def _refresh(branch):
    try:
        with _guard:
            cached = _cache.get(branch)
        previous = cached[1] if cached else _read(f"magnit-{branch}.json")
        data = collect_catalog(branch, _read("magnit-seeds.json"), previous)
        with _guard:
            _cache[branch] = (time.monotonic(), data)
    except CatalogRefreshError:
        pass  # Continue serving the last dated observation.
    finally:
        with _guard:
            _pending.discard(branch)


def get_catalog(branch):
    """Return immediately, refreshing verified product pages in the background."""
    if branch not in BRANCHES:
        raise ValueError("Неизвестный магазин Магнит")
    now = time.monotonic()
    with _guard:
        cached = _cache.get(branch)
        if cached and now - cached[0] < 1800:
            return deepcopy(cached[1])
        if branch not in _pending and now - _attempt.get(branch, -float("inf")) >= 300:
            _attempt[branch] = now
            _pending.add(branch)
            threading.Thread(target=_refresh, args=(branch,), daemon=True).start()
    if cached:
        data = deepcopy(cached[1])
    else:
        data = _read(f"magnit-{branch}.json")
    data["live"] = False
    return data


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Обновить снимок выбранного магазина Магнит")
    parser.add_argument("--branch", choices=BRANCHES, default="992369")
    code = parser.parse_args().branch
    try:
        result = write_snapshot(code, _read("magnit-seeds.json"), DATA / f"magnit-{code}.json")
    except CatalogRefreshError as error:
        parser.exit(1, f"{error}\n")
    print(f"{code}: {result['verifiedCount']}/{result['trackedCount']} verified, {result['lastRefreshAt']}")
