"""Check one-click handoff in an isolated browser profile, without sending a retail order."""

import argparse
import mimetypes
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SITE = "https://danielkennett.github.io/krasnodar-racion/"
CHECKOUT = "https://eda.yandex.ru/checkout?placeSlug=pyatyorochka_wzrvb"


def check(channel):
    extension = ROOT / "edge-cart"
    with TemporaryDirectory(prefix="racion-extension-") as profile, sync_playwright() as playwright:
        context = playwright.chromium.launch_persistent_context(
            profile, channel=channel, headless=True,
            args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}"],
        )
        try:
            destinations = []

            def serve(route):
                url = route.request.url
                if url == CHECKOUT:
                    destinations.append(url)
                    route.fulfill(content_type="text/html", body="<h1>Checkout</h1>")
                elif url.startswith("http://127.0.0.1:34179/handoff?"):
                    route.fulfill(content_type="text/html; charset=utf-8", body="<h1>Домашняя корзина</h1>")
                elif url.startswith(SITE):
                    relative = urlsplit(url).path.removeprefix("/krasnodar-racion/")
                    path = ROOT / "dist" / (relative or "index.html")
                    if path.is_file():
                        content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
                        route.fulfill(path=path, content_type=content_type)
                    else:
                        route.fulfill(status=404)
                else:
                    if url.startswith("https://alice.yandex.ru/"):
                        destinations.append(url)
                    route.abort()

            context.route("**/*", serve)
            page = context.pages[0]
            page.goto(SITE + "#edge-check")
            expect(page.locator("html")).to_have_attribute("data-alice-cart-helper", "ready")
            page.goto(SITE + "?week=2026-12-05&basket=5ka")
            home = page.get_by_role("button",name="Открыть домашнюю корзину")
            with context.expect_page() as opened:
                home.click()
            bridge = opened.value
            bridge.wait_for_url("http://127.0.0.1:34179/handoff*")
            expect(bridge.get_by_role("heading")).to_have_text("Домашняя корзина")
            assert not destinations
            print(f"{channel}: public handoff opens the paired desktop bridge without Alice.")
        finally:
            context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", choices=("msedge", "chromium"), default="msedge")
    check(parser.parse_args().channel)
