"""Local preview for the quiz, with the original /racion entry route."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import html
import importlib
import json
import math
from pathlib import Path
import sqlite3
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

import retail_watch


def cart_products(form):
    rows = json.loads(parse_qs(form, max_num_fields=2)["products"][0])
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100:
        raise ValueError("Invalid number of products")
    seen = set()
    products = []
    for row in rows:
        sku, quantity = row["id"], row["q"]
        if (type(sku) is not int or not 1 <= sku <= 999999999 or sku in seen
                or type(quantity) not in (int, float) or not math.isfinite(quantity)
                or not 0.01 <= quantity <= 40):
            raise ValueError("Invalid quantity or product ID")
        seen.add(sku)
        products.append({"id": sku, "q": quantity})
    return products


def vkusvill_link(products):
    payload = {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
               "params": {"name": "vkusvill_cart_link_create", "arguments": {"products": products}}}
    request = Request("https://mcp.vkusvill.ru/mcp", data=json.dumps(payload).encode(),
                      headers={"Content-Type": "application/json", "Accept": "application/json, text/event-stream",
                               "MCP-Protocol-Version": "2025-06-18"})
    with urlopen(request, timeout=20) as response:
        rpc = json.load(response)
    result = json.loads(rpc["result"]["content"][0]["text"])
    link = result["data"]["link"]
    url = urlsplit(link)
    if (result.get("ok") is not True or url.scheme != "https"
            or url.netloc not in ("vkusvill.ru", "www.vkusvill.ru")
            or any(ord(char) < 32 for char in link)):
        raise ValueError("Invalid cart link")
    return link


class QuizHandler(SimpleHTTPRequestHandler):
    def local_origin(self):
        origins = {"null", "http://127.0.0.1:4173", "http://localhost:4173"}
        origins.update("http://" + host + ":" + str(self.server.server_port) for host in ("127.0.0.1", "localhost"))
        return self.headers.get("Origin") in origins

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        if self.local_origin():
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Vary", "Origin")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def watch_request_allowed(self):
        port = self.server.server_port
        return (self.headers.get("Host") in {f"localhost:{port}", f"127.0.0.1:{port}"}
                and (not self.headers.get("Origin") or self.local_origin()))

    def watch(self, write=False):
        if not self.watch_request_allowed():
            self.send_json(403, {"error": "Откройте подписки в локальном приложении."})
            return
        try:
            watch = self.server.stock_watch
            if write:
                size = int(self.headers.get("Content-Length", "0"))
                if self.headers.get_content_type() != "application/json" or not 0 < size <= 1024:
                    raise ValueError("Ожидается небольшая JSON-команда подписки.")
                payload = json.loads(self.rfile.read(size))
                if not isinstance(payload, dict):
                    raise ValueError("Проверьте данные подписки.")
                key = tuple(payload.get(k) for k in ("store", "branch", "sku"))
                if any(not isinstance(v, str) or not 1 <= len(v) <= 80 for v in key):
                    raise ValueError("Укажите магазин, филиал и товар.")
                if payload.get("action") == "subscribe":
                    watch.subscribe(*key)
                elif payload.get("action") == "unsubscribe":
                    watch.unsubscribe(*key)
                else:
                    raise ValueError("Неизвестная команда подписки.")
            self.send_json(200, watch.state())
        except retail_watch.Unsupported as error:
            self.send_json(409, {"error": str(error)})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except (OSError, sqlite3.Error):
            self.send_json(503, {"error": "Подписки временно недоступны."})

    def do_OPTIONS(self):
        if urlsplit(self.path).path != "/api/retail/watch" or not self.watch_request_allowed() or not self.local_origin():
            self.send_error(403)
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def retail(self, route):
        query = parse_qs(route.query)
        store = query.get("store", [""])[0]
        modules = {"magnit": "retail_magnit", "five": "retail_five"}
        status = 200
        try:
            adapter = importlib.import_module(modules[store])
            branches = adapter.branches()
            if route.path == "/api/retail/branches":
                payload = branches
            elif route.path == "/api/retail/catalog":
                branch = query.get("branch", [""])[0]
                if branch not in {str(row["id"]) for row in branches}:
                    raise KeyError("branch")
                payload = adapter.get_catalog(branch)
            else:
                raise KeyError("route")
        except KeyError:
            status, payload = 404, {"error": "Магазин не найден"}
        except (ValueError, OSError, ImportError, RuntimeError):
            status, payload = 503, {"error": "Каталог магазина сейчас недоступен"}
        self.send_json(status, payload)

    def cart_error(self, status, message):
        body = ('<!doctype html><html lang="ru"><meta charset="utf-8">'
                '<meta name="viewport" content="width=device-width,initial-scale=1">'
                '<link rel="stylesheet" href="/style.css"><title>Корзина ВкусВилла</title>'
                '<main class="shell cart-error"><h1>Корзина ВкусВилла</h1><p>' + html.escape(message) +
                '</p><p class="note">Вернись во вкладку с меню. Список покупок сохранён.</p></main></html>').encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if urlsplit(self.path).path == "/api/retail/watch":
            self.watch(write=True)
            return
        if self.path != "/api/vkusvill-cart":
            self.send_error(404)
            return
        origin = self.headers.get("Origin")
        if origin and origin not in {"null", "http://127.0.0.1:" + str(self.server.server_port),
                                     "http://localhost:" + str(self.server.server_port)}:
            self.cart_error(403, "Открой корзину из своего меню.")
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 16000 or self.headers.get_content_type() != "application/x-www-form-urlencoded":
                raise ValueError("Unexpected form")
            products = cart_products(self.rfile.read(size).decode())
        except (ValueError, KeyError, TypeError, IndexError):
            self.cart_error(400, "Проверь список и количество товаров.")
            return
        try:
            link = vkusvill_link(products)
        except (URLError, OSError, ValueError, KeyError, TypeError, IndexError):
            self.cart_error(502, "ВкусВилл сейчас не вернул ссылку. Попробуй ещё раз или выбери другую доставку.")
            return
        if self.headers.get("Accept") == "application/json":
            body = json.dumps({"url": link}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            if origin == "null":
                self.send_header("Access-Control-Allow-Origin", "null")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(303)
        self.send_header("Location", link)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        route = urlsplit(self.path)
        if route.path == "/api/retail/watch":
            self.watch()
            return
        if route.path.startswith("/api/retail/"):
            self.retail(route)
            return
        if route.path == "/racion/":
            self.send_response(302)
            self.send_header("Location", "/racion" + ("?" + route.query if route.query else ""))
            self.end_headers()
            return
        if route.path == "/racion":
            self.path = "/index.html"
        super().do_GET()


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--port", default=4173, type=int)
    port = parser.parse_args().port
    root = Path(__file__).resolve().parent / "dist"
    handler = partial(QuizHandler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        server.stock_watch = retail_watch.StockWatch(retail_watch.local_database())
        server.stock_watch.start()
        try:
            server.serve_forever()
        finally:
            server.stock_watch.stop()
