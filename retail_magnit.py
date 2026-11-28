"""Public Magnit storefront for two explicitly selected Krasnodar branches."""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import gzip
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import threading
import time
from urllib.request import Request, urlopen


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
    if street.lower() not in title.lower() or not re.search(r"\b" + house + r"\b", title):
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
    if offers.get("priceCurrency") != "RUB" or not price or price <= 0 or price * 100 != cents:
        raise ValueError("Цена за позицию не подтверждена")
    availability = offers.get("availability", "").rsplit("/", 1)[-1]
    available = {"InStock": True, "OutOfStock": False, "SoldOut": False}.get(availability)
    quantity = _unpack(nodes, detail["quantity"]) if "quantity" in detail else None
    if isinstance(quantity, (float, int)) and available is not None and (quantity > 0) != available:
        available = None
    result = {"id": sku, "name": schema["name"], "unit": "pack", "priceKop": int(cents),
              "url": product_url(branch, seed["path"]), "available": available}
    for key in ("category", "ingredientId", "brand", "snackKind"):
        if key in seed:
            result[key] = seed[key]
    weighted = _unpack(nodes, detail["weighted"]) or {}
    if weighted.get("isWeighted"):
        per_kg = weighted.get("unitPrice")
        step = weighted.get("step")
        if weighted.get("unitLabel") not in {"1кг", "1 кг"} or not per_kg or not step:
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
                                    "Accept-Encoding": "gzip, identity"})
    with urlopen(request, timeout=10) as response:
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


def _refresh(branch):
    try:
        seeds = _read("magnit-seeds.json")

        def read_one(seed):
            try:
                return fetch_product(branch, seed)
            except (ValueError, OSError, EOFError, KeyError, TypeError, IndexError, RecursionError):
                return None

        with ThreadPoolExecutor(max_workers=3) as workers:
            products = [p for p in workers.map(read_one, seeds) if p]
        # A site-wide network/markup error must not replace a usable dated snapshot.
        if len(products) >= len(seeds) * 0.70:
            data = _catalog(branch, products, datetime.now(timezone.utc).isoformat(timespec="seconds"), True)
            data["partial"] = len(products) < len(seeds)
            with _guard:
                _cache[branch] = (time.monotonic(), data)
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
