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
    assert data["store"] == "Пятёрочка"
    cart.get_by_text("Порции и питание на 7 дней", exact=True).click(timeout=1500)
    days_view = cart.locator(".delivery-day")
    expect(days_view).to_have_count(7)
    request = cart.get_by_label("Запрос для Яндекс Еды")
    order = request.input_value()
    assert "MGH200" in order and "фактическую скидку" in order and "Согласуй" not in order
    for line, portions in zip(result["basket"]["lines"], data["portions"], strict=True):
        days = [sum(meal["grams"].get(line["id"], 0) for meal in day["meals"]) for day in result["days"]]
        assert portions[2:] == days
        day_text = "/".join(f"{n:g}".replace(".", ",") for n in days)
        assert day_text in order.replace("\u00a0", "").replace("\u202f", "")
        assert order.count(line["name"]) == 1
    for day_index, day in enumerate(result["days"]):
        shown = days_view.nth(day_index)
        expect(shown).to_contain_text(f"День {day_index + 1}")
        _, energy, protein = shown.locator("h3").inner_text().replace("\u00a0", "").replace("\u202f", "").split(" · ")
        assert abs(float(energy.split()[0]) - day["nutrients"][0]) <= 0.500001
        assert abs(float(protein.split()[0].replace(",", ".")) - day["nutrients"][1]) <= 0.050001
        ingredient = next(iter(day["meals"][0]["grams"]))
        row = next(line for line in result["basket"]["lines"] if line["id"] == ingredient)
        grams = sum(meal["grams"].get(ingredient, 0) for meal in day["meals"])
        expect(shown).to_contain_text(row["name"] + " — " + f"{grams:g}".replace(".", ",") + " г")
        for nutrient in (0, 1):
            calculated = sum(row[nutrient] * row[2 + day_index] / 100 for row in data["portions"])
            assert abs(calculated - day["nutrients"][nutrient]) < 0.000001
    promo = cart.get_by_label("Промокод для проверки")
    promo.fill("")
    assert "MGH200" not in request.input_value() and "доступные купоны в кассе" in request.input_value()
    promo.fill("OTHER")
    assert "OTHER" in request.input_value() and "200 ₽" not in request.input_value()
    cart.get_by_role("button", name="Закрыть корзину").click()


def swap(page, day, slot):
    before = saved(page)["week"]
    page.locator(f'[data-focus="swap-{slot}"]').click()
    dialog = page.locator("dialog.rw-dialog[open]")
    select = dialog.locator("select")
    expect(select).to_be_visible()
    expect(dialog.get_by_role("status")).not_to_contain_text("Проверяем")
    if not select.locator("option").count():
        dialog.get_by_label("Показать все варианты").check()
    ids = select.locator("option").evaluate_all("options => options.map(o => o.value).filter(Boolean)")
    choice = page.evaluate("""([state, day, slot, ids]) => {
        const current = state.slots[day][slot];
        const costs = ReceiptWeekModel.evaluate(state).basket.totalKop;
        let fallback;
        for (const id of ids) {
            if (id === current) continue;
            const next = ReceiptWeekModel.preview(state,day,slot,id,{matchPortion:true});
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
        following = saved(page, "2026-12-05")
        past = {dish for day in current["week"]["slots"] for dish in day}
        assert set(following["previous"]["ids"]) == past
        assert sum(dish in past for day in following["week"]["slots"] for dish in day) <= 2
        check_limits(page, following["week"])
        host.locator('[data-detail="previous-context"] > summary').click()
        expect(host.locator('[data-detail="previous-context"]')).to_contain_text("Блюда прошлой недели")
        page.go_back()
        expect(host.locator('[data-focus="week-date"]')).to_have_value(DATE)
        assert saved(page)["week"] == current["week"]
        host.locator('[data-focus="tab-cart"]').click()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        host.get_by_role("link",name="Список для доставки").click()
        check_cart(page, result)
        check_basket_history(browser, base)
        page.goto(base + "racion/?week=" + DATE)
        expect(host).to_be_visible()
        assert saved(page)["week"] == current["week"]
        assert not errors, errors
    finally:
        page.close()


def check_basket_history(browser, base):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    second_device = browser.new_page()
    try:
        legacy = {"v": 1, "store": "Магнит Семейный", "cold": True, "budget": 2800, "protein": 160,
                  "kcal": 1500, "items": [["Тунец Барс", 250, 17000]], "portions": [[120, 24, 100, 50, 0, 0, 50, 0, 50]]}
        page.goto(base + "#basket=" + quote(json.dumps(legacy, ensure_ascii=False)))
        cart = page.locator("#shared-cart")
        cart.get_by_text("Использовать для следующей недели", exact=True).click()
        cart.get_by_label("Дата начала недели этой корзины").fill("2026-12-26")
        cart.get_by_role("button", name="Открыть следующую неделю").click()
        date = "2027-01-02"
        expect(page).to_have_url(base + "?week=" + date)
        state = saved(page, date)
        assert state["week"]["base"] == "cold"
        assert state["previous"]["ids"] == [] and state["previous"]["grams"] == [250]
        original_history = quote(json.dumps(state["previous"], ensure_ascii=False))
        page.reload()
        host = page.locator("#receipt-week")
        host.locator('[data-detail="previous-context"] > summary').click()
        expect(host.locator('[data-detail="previous-context"]')).to_contain_text("Тунец Барс — 250 г")
        host.get_by_text("Уточнить блюда из прошлой корзины", exact=True).click()
        host.get_by_label("Найти блюдо прошлой недели").fill("Тунец с горошком")
        host.get_by_role("checkbox", name="Тунец с горошком и свежим огурцом").check()
        host.get_by_role("button", name="Сохранить блюда в истории").click()
        state = saved(page, date)
        assert state["previous"]["ids"] == ["cold-week-tuna-peas"]
        page.goto(base + "?week=" + date + "#previous=" + original_history)
        expect(page).to_have_url(base + "?week=" + date)
        assert saved(page, date)["previous"] == state["previous"]
        page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>window.copiedWeek=t}})")
        host.locator('.rw-options > summary').click()
        host.locator('[data-focus="share"]').click()
        page.wait_for_function("window.copiedWeek")
        second_device.goto(page.evaluate("window.copiedWeek"))
        assert saved(second_device, date)["previous"] == state["previous"]
        assert saved(second_device, date)["week"] == state["week"]
        second_device.locator('[data-focus="tab-cart"]').click()
        second_device.get_by_role("link",name="Список для доставки").click()
        handoff = second_device.locator("#shared-cart").get_by_label("Запрос для Яндекс Еды").input_value()
        assert "основные продукты прошлой недели — Тунец Барс" in handoff
        host.locator('[data-focus="next-week"]').click()
        next_state = saved(page, "2027-01-09")
        assert next_state["previous"]["source"] == "menu"
        assert set(next_state["previous"]["ids"]) == {id for day in state["week"]["slots"] for id in day}
        check_limits(page, next_state["week"])
        host.locator('[data-focus="swap-0"]').click()
        host.get_by_label("Показать все варианты").check()
        choices = host.locator("dialog[open] select option")
        expect(choices.filter(has_text="было на прошлой неделе").first).to_be_attached()
    finally:
        page.close()
        second_device.close()
