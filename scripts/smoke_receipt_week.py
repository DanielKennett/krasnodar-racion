"""Check editable weeks in a phone-sized browser and across independent devices."""

import json
from urllib.parse import quote, unquote, urlsplit

from playwright.sync_api import expect


DATE = "2026-11-28"


def saved(page, date=DATE):
    return page.evaluate("date => JSON.parse(localStorage.getItem('kuban-receipt-week-v1:' + date))", date)


def check_limits(page, state):
    result = page.evaluate("state => ReceiptWeekModel.evaluate(state)", state)
    assert result["ok"], result["reason"]
    assert len(result["days"]) == 7
    for day in result["days"]:
        kcal, protein, *_ = day["nutrients"]
        assert kcal <= 1500 and protein >= 160 and len(day["meals"]) == 4
    basket = result["basket"]
    assert basket["totalKop"] == basket["feesKop"] + sum(line["costKop"] for line in basket["lines"]) <= 280000
    return result


def check_snapshot(browser, base, link, current):
    phone = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    try:
        phone.goto(link)
        expect(phone.locator("#receipt-week")).to_be_visible()
        assert saved(phone)["week"] == current["week"]
        assert (saved(phone)["day"], saved(phone)["tab"]) == (current["day"], current["tab"])
        phone.goto(base)
        expect(phone).to_have_url(base + "?week=" + DATE)
        assert saved(phone)["week"] == current["week"]
        original = quote(json.dumps([1, "original", [], {}, 0, "menu"]))
        phone.goto(base + "?week=" + DATE + "#plan=" + original)
        expect(phone.locator("#week-notice")).to_be_visible()
        phone.get_by_role("button", name="Оставить своё меню").click()
        assert saved(phone)["week"] == current["week"]
        phone.goto(base + "?week=" + DATE + "#plan=broken")
        expect(phone.locator("#week-notice")).to_contain_text("повреждена")
        assert saved(phone)["week"] == current["week"]
    finally:
        phone.close()


def check_cart(page, result):
    cart = page.locator("#shared-cart")
    expect(cart).to_be_visible()
    expect(cart.locator(".delivery-products li")).to_have_count(len(result["basket"]["lines"]))
    data = json.loads(unquote(urlsplit(page.url).fragment.removeprefix("basket=")))
    assert data["items"] == [[line["name"], line["boughtGrams"], line["costKop"]] for line in result["basket"]["lines"]]
    assert "deliveryAddress" not in data and "placeSlug" not in data
    cart.get_by_role("button", name="Закрыть корзину").click()


def swap(page, day, slot):
    before = saved(page)["week"]
    page.locator(f'[data-focus="swap-{slot}"]').click()
    dialog = page.locator("dialog.rw-dialog[open]")
    select = dialog.locator("select")
    expect(select).to_be_visible()
    ids = select.locator("option").evaluate_all("options => options.map(o => o.value).filter(Boolean)")
    choice = page.evaluate("""([state, day, slot, ids]) => {
        const current = state.slots[day][slot];
        const costs = ReceiptWeekModel.evaluate(state).basket.totalKop;
        let fallback;
        for (const id of ids) {
            if (id === current) continue;
            const next = ReceiptWeekModel.preview(state,day,slot,id);
            if (!next.ok) continue;
            if (next.week.basket.totalKop !== costs) return id;
            fallback ||= id;
        }
        return fallback;
    }""", [before, day, slot, ids])
    assert choice, "Expected at least one feasible alternative for this meal"
    select.select_option(choice)
    expect(dialog.locator(".rw-compare-price")).to_be_visible()
    assert saved(page)["week"] == before
    dialog.locator(".rw-primary").click()
    expect(dialog).to_have_count(0)
    after = saved(page)["week"]
    assert after["slots"][day][slot] == choice
    return check_limits(page, after)


def check_receipt_week(browser, base):
    page = browser.new_page(viewport={"width": 360, "height": 800}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    try:
        page.goto(base)
        page.locator('body > .app-bottom-nav [data-app-tab="menu"]').click()
        host = page.locator("#receipt-week")
        expect(host).to_be_visible()
        assert check_limits(page, saved(page)["week"])["basket"]["totalKop"] == 277220
        host.locator('[data-focus="method-0-0"]').click()
        host.locator('.rw-options > summary').click()
        host.locator('[data-focus="preset"]').click()
        dialog = page.locator("dialog.rw-dialog[open]")
        expect(dialog.locator(".rw-table")).to_be_visible()
        dialog.locator(".rw-primary").click()
        expect(dialog).to_have_count(0)
        assert saved(page)["week"]["base"] == "varied"
        host.locator('[data-focus="day-1"]').click()
        swap(page, 1, 1)
        result = swap(page, 1, 3)
        host.locator('[data-focus="tab-prep"]').click()
        expect(host.locator('[data-focus="tab-prep"]')).to_have_attribute("aria-pressed", "true")
        page.reload()
        expect(host.locator('[data-focus="tab-prep"]')).to_have_attribute("aria-pressed", "true")
        current = saved(page)
        assert current["day"] == 1
        page.evaluate("""Object.defineProperty(navigator,'clipboard',{configurable:true,
            value:{writeText:async text => window.receiptCopied = text}})""")
        host.locator('.rw-options > summary').click()
        host.locator('[data-focus="share"]').click()
        page.wait_for_function("window.receiptCopied && window.receiptCopied.includes('#plan=')")
        check_snapshot(browser, base, page.evaluate("window.receiptCopied"), current)
        chooser = host.locator('[data-focus="week-date"]')
        chooser.fill("2026-12-05")
        chooser.dispatch_event("change")
        assert saved(page, "2026-12-05")["week"]["base"] == "varied"
        page.go_back()
        expect(host.locator('[data-focus="week-date"]')).to_have_value(DATE)
        assert saved(page)["week"] == current["week"]
        host.locator('[data-focus="tab-cart"]').click()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        host.locator("a.rw-primary").click()
        check_cart(page, result)
        page.goto(base + "racion/?week=" + DATE)
        expect(host).to_be_visible()
        assert saved(page)["week"] == current["week"]
        assert not errors, errors
    finally:
        page.close()
