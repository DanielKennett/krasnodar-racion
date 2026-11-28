"""Exercise a Pages artifact under a repository URL with Chromium and Playwright."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote, urlsplit

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def smoke(site):
    # Serving the parent makes root-relative script or API URLs fail, just like project Pages.
    handler = partial(QuietHandler, directory=str(site.parent))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        base = f"{origin}/{quote(site.name)}/"
        browser = playwright.chromium.launch()
        try:
            for entry in ("", "racion"):
                page = browser.new_page()
                errors = []
                requests = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.on("requestfailed", lambda request: errors.append(f"{request.failure} {request.url}"))
                page.on("response", lambda response: errors.append(f"{response.status} {response.url}")
                        if response.status >= 400 else None)
                page.on("request", lambda request: requests.append(request.url))
                page.goto(base + entry)
                expect(page.get_by_role("button", name="Магнит", exact=True)).to_be_visible()
                for name, store in (("Магнит", "magnit"), ("Пятёрочка", "five")):
                    page.get_by_role("button", name=name, exact=True).click()
                    options = page.locator("#retail-branch option")
                    expect(options.nth(1)).to_be_attached()
                    branches = options.evaluate_all("(options) => options.map(o => o.value)")
                    for branch in branches:
                        page.locator("#retail-branch").select_option(branch)
                        data = page.evaluate("""async ([name, branch]) => {
                            const data = await RetailShop.catalog({stores:[name],retailBranch:branch});
                            return {store:data.store, branch:data.branch, date:data.checkedAt || data.referenceCheckedAt,
                                live:data.live, count:data.products.length, hints:data.productHints?.length,
                                unpriced:data.productHints?.every(p => p.priceKop == null && p.available == null),
                                address:data.address, offline:data.offline};
                        }""", [name, branch])
                        assert data["store"] == store and data["branch"] == branch and data["date"], data
                        assert "Краснодар" in data["address"] and not data["live"] and not data["offline"], data
                        if store == "magnit":
                            assert data["count"] > 0, data
                        else:
                            assert data["hints"] > 0 and data["unpriced"], data
                    page.get_by_role("button", name="Готовая еда", exact=True).click()
                    dialog = page.locator("#ready-food")
                    expect(dialog.locator("#ready-origin")).to_contain_text("Справочные данные")
                    expect(dialog.locator("#ready-branch")).to_contain_text(data["address"])
                    expect(dialog.locator(".ready-card").first).to_be_visible()
                    expect(dialog.locator(".stock-watch-button")).to_have_count(0)
                    if store == "five":
                        expect(dialog.locator(".ready-card").first).to_contain_text("Цена не указана")
                    dialog.locator("[data-ready-close]").click()
                week, protein = page.evaluate("""async () => {
                    const run = (path, message) => new Promise((resolve, reject) => {
                        const worker = new Worker(path);
                        worker.onmessage = event => { worker.terminate(); resolve(event.data); };
                        worker.onerror = event => { worker.terminate(); reject(new Error(event.message)); };
                        worker.postMessage(message);
                    });
                    const week = await run('plan-worker.js', {
                        adults:1, meals:['breakfast','lunch','dinner'], equipment:['Плита'], budget:5000
                    });
                    const repair = await run('protein-worker.js', {action:'find',args:[week,{},0,null]});
                    return [week.days.length, repair.reason];
                }""")
                assert week == 7 and protein, (week, protein)
                page.evaluate("""() => {
                    const panel = document.createElement('section');
                    panel.id = 'test-handoff';
                    document.body.append(panel);
                    DeliveryHandoff.render(panel,[{id:'rice',name:'Рис',grams:400}],{stores:['ВкусВилл']});
                    panel.append(StockWatch.feed());
                }""")
                panel = page.locator("#test-handoff")
                expect(panel.locator('a[href^="https://vkusvill.ru/"]').first).to_be_visible()
                expect(panel.locator('form[action*="/api/"]')).to_have_count(0)
                expect(panel.get_by_text("Уведомления о поступлениях").first).to_be_visible()
                expect(panel.locator("button", has_text="Сообщить о поступлении")).to_have_count(0)
                assert all(url.startswith(base) and "/api/" not in urlsplit(url).path for url in requests), requests
                assert not errors, errors
                page.close()
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path, help="Directory produced by build_pages.py")
    smoke(parser.parse_args().site.resolve(strict=True))
    print("Pages smoke passed for both entry routes, catalogs, workers, delivery and stock notifications.")
