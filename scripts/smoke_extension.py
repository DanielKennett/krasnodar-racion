"""Check one-click handoff in an isolated browser profile, without sending a retail order."""

import argparse
import mimetypes
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
SITE = "https://danielkennett.github.io/krasnodar-racion/"
ALICE = "https://alice.yandex.ru/"
TASK_PAGE = """<!doctype html><html lang="ru"><meta charset="utf-8">
<label><input type="radio" value="agentic" checked>Действуй!</label>
<textarea data-testid="inputbase-textarea"></textarea><button disabled>Отправить</button>
<output></output><script>
const input = document.querySelector('textarea');
const submit = document.querySelector('button');
input.addEventListener('input', () => { submit.disabled = !input.value; });
submit.addEventListener('click', () => {
    const sent = JSON.parse(sessionStorage.getItem('sent') || '[]');
    sent.push(input.value);
    sessionStorage.setItem('sent', JSON.stringify(sent));
    document.querySelector('output').textContent = String(sent.length);
});
</script></html>"""


def check(channel):
    extension = ROOT / "edge-cart"
    with TemporaryDirectory(prefix="racion-extension-") as profile, sync_playwright() as playwright:
        context = playwright.chromium.launch_persistent_context(
            profile, channel=channel, headless=True,
            args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}"],
        )
        try:
            def serve(route):
                url = route.request.url
                if url.startswith(ALICE):
                    route.fulfill(content_type="text/html; charset=utf-8", body=TASK_PAGE)
                elif url.startswith(SITE):
                    relative = urlsplit(url).path.removeprefix("/krasnodar-racion/")
                    path = ROOT / "dist" / (relative or "index.html")
                    if path.is_file():
                        content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
                        route.fulfill(path=path, content_type=content_type)
                    else:
                        route.fulfill(status=404)
                else:
                    route.abort()

            context.route("**/*", serve)
            page = context.pages[0]
            page.goto(SITE + "#edge-check")
            expect(page.locator("html")).to_have_attribute("data-alice-cart-helper", "ready")
            expect(page.get_by_text("Расширение подключено в этой вкладке.", exact=False)).to_be_visible()
            expect(page.get_by_text("Эта вкладка не видит расширение.", exact=False)).to_be_hidden()
            page.get_by_role("link", name="К планировщику").click()
            page.evaluate("""() => {
                const area = document.createElement('section');
                document.body.append(area);
                DeliveryHandoff.render(area, [{id:'oat', name:'Хлопья овсяные', grams:500}],
                    {stores:[], budget:2800, hasLimit:true, kcalLimit:1500,
                     hasMacros:true, macroLimits:{protein:{min:160}}});
            }""")
            page.get_by_label("Сервис доставки").select_option("eda")
            order = page.get_by_label("Запрос для Яндекс Еды").input_value()
            assert "Хлопья овсяные" in order and "160 г" in order
            page.get_by_role("link", name="Собрать корзину в Алисе").click()
            page.wait_for_url(ALICE + "?space=agentic&suggest_set=delegate")
            expect(page.locator("output")).to_have_text("1")
            assert page.evaluate("JSON.parse(sessionStorage.getItem('sent'))") == [order]
            worker = next(worker for worker in context.service_workers if worker.url.endswith("/transfer.js"))
            assert not worker.evaluate("async () => Object.keys(await chrome.storage.session.get(null)).length")
            page.reload()
            expect(page.locator("textarea")).to_have_value("")
            assert page.evaluate("JSON.parse(sessionStorage.getItem('sent'))") == [order]
            print(f"{channel}: one click transferred the exact shopping list once; reload preserved the count.")
        finally:
            context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", choices=("msedge", "chromium"), default="msedge")
    check(parser.parse_args().channel)
