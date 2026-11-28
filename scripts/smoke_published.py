"""Exercise sourced recipes, cold meals, shopping and sharing on a phone viewport."""

import json
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect
from smoke_receipt_week import saved


def check_published_cold(browser, base):
    page = browser.new_page(viewport={"width": 360, "height": 800}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    url = base + "?week=2026-11-28&variant=varied"
    try:
        page.goto(url + "#published")
        catalog = page.locator("#recipe-catalog")
        expect(catalog).to_be_visible()
        expect(page.locator(".pub-card").first).to_be_visible()
        assert page.locator(".pub-card").count() >= 48
        page.locator("#pub-reader-favorites").check()
        ratings = page.evaluate("""() => [...document.querySelectorAll('.pub-card')].map(node =>
            ReceiptWeekFood.published.find(r => r.id === node.dataset.recipe).rating)""")
        assert ratings and all(r["count"] >= 10 and r["value"] * 5 / r["scale"] >= 4.5 for r in ratings)
        page.locator("#pub-reader-favorites").uncheck()
        page.locator("#pub-query").fill("драники")
        card = page.locator('.pub-card[data-recipe="pub-grill-draniki"]')
        card.locator("summary").click()
        expect(card.get_by_role("link")).to_have_attribute("target", "_blank")
        assert "food.ru/recipes/" in card.get_by_role("link").get_attribute("href")
        page.locator("#pub-query").fill("")
        page.locator("#pub-fit").check()
        for day in range(7):
            page.locator("#pub-day").select_option(str(day))
            if page.locator(".pub-card").count():
                break
        first = page.locator(".pub-card").first
        expect(first).to_be_visible()
        recipe_id = first.get_attribute("data-recipe")
        first.locator("summary").click()
        before = saved(page)["week"]
        first.locator("[data-preview]").click()
        dialog = page.locator("dialog.rw-dialog[open]")
        expect(dialog.locator("select")).to_have_value(recipe_id)
        assert saved(page)["week"] == before
        dialog.locator(".rw-primary").click()
        assert recipe_id in saved(page)["week"]["slots"][day]

        page.goto(url + "#cold")
        branch = page.locator("#pub-branch-stock")
        branch.locator("summary").click()
        expect(branch.locator(".pub-branch-row").first).to_be_visible()
        known = page.evaluate("""async () => {
            const data = await RetailShop.catalog({stores:['Магнит'],retailBranch:'992369'});
            return data.products.filter(p => p.available === true && !p.manual && RetailShop.usable(p)).map(p => String(p.id));
        }""")
        assert set(branch.locator(".pub-branch-row").evaluate_all("rows => rows.map(r => r.dataset.sku)")).issubset(known)
        for term, product in [("сосиски","readySausageChicken"),("горошек","greenPeaCan"),("салат","salad")]:
            page.locator("#pub-query").fill(term)
            item = page.locator('.pub-product[data-product="' + product + '"]')
            item.locator("summary").click()
            expect(item.get_by_role("link").first).to_be_visible()
            if product == "readySausageChicken":
                item.get_by_role("button", name="Найти блюда с этим продуктом").click()
                matches = page.locator(".pub-card").evaluate_all("nodes => nodes.map(n => n.dataset.recipe)")
                assert matches and page.evaluate("""ids => ids.every(id =>
                    ReceiptWeekFood.recipes[id].grams.readySausageChicken > 0)""", matches)
        page.locator("#pub-query").fill("")
        page.locator("#pub-cold-week").click()
        expect(dialog.locator(".rw-table")).to_be_visible()
        expected = page.evaluate("ReceiptWeekModel.evaluate(ReceiptWeekModel.create('cold')).basket.totalKop")
        previous = saved(page)["week"]
        assert expected <= 280000
        dialog.get_by_role("button", name="Подобрать один приём пищи в текущий бюджет").click()
        expect(page.locator("#pub-fit")).to_be_checked()
        assert saved(page)["week"] == previous
        page.locator("#pub-cold-week").click()
        dialog.get_by_role("button", name="Оставить текущую неделю").click()
        assert saved(page)["week"] == previous
        page.locator('[data-focus="cold-mode"]').click()
        dialog.locator(".rw-primary").click()
        current = saved(page)["week"]
        assert current["base"] == "cold"
        page.locator('[data-focus="next-week"]').click()
        assert saved(page, "2026-12-05")["week"]["base"] == "cold"
        page.locator('[data-focus="previous-week"]').click()
        assert saved(page)["week"] == current
        page.locator('[data-focus="tab-prep"]').click()
        expect(page.get_by_role("heading", name="Что открыть и подать")).to_be_visible()
        expect(page.locator('[data-detail^="cold-day-"]')).to_have_count(7)
        page.reload()
        expect(page.locator('[data-focus="tab-prep"]')).to_have_attribute("aria-pressed","true")
        page.locator('[data-focus="tab-cart"]').click()
        quote_panel = page.locator('[data-detail="store-quote"]')
        quote_panel.locator("summary").first.click()
        quote_panel.get_by_label("Магазин и филиал в Яндекс Еде").fill("Магнит Семейный")
        quote_panel.get_by_role("button", name="Открыть сверку").click()
        quote_panel.locator('[data-focus="store-salad"]').click()
        page.get_by_role("button", name="Нет в наличии", exact=True).click()
        quote_panel.locator('[data-focus="replace-salad"]').click()
        repair = quote_panel.get_by_label("Запрос для Яндекс Еды").input_value()
        assert "Нужна замена" in repair and "салат" in repair.lower() and "MGH200" in repair
        assert "дням 1–7" in repair and "Семейный" in repair
        page.locator('[data-focus="tab-menu"]').click()
        page.locator('[data-focus="tab-cart"]').click()
        direct = page.locator(".rw-delivery")
        expect(direct.locator("[data-alice-task]")).to_be_visible()
        assert "нет нужного количества, подбери замену" in direct.get_by_label("Запрос для Яндекс Еды").input_value()
        page.get_by_role("link", name="Список для доставки").click()
        page.locator("#shared-cart summary").filter(has_text="Список покупок").click()
        expect(page.locator("#shared-cart .delivery-products li").first).to_be_visible()
        cart = json.loads(unquote(urlsplit(page.url).fragment.removeprefix("basket=")))
        assert sum(row[2] for row in cart["items"]) + cart["feesKop"] == expected
        assert cart["budget"] == 2800
        order = page.locator("#shared-cart").get_by_label("Запрос для Яндекс Еды").input_value()
        assert "нет нужного количества, подбери замену" in order
        assert cart["cold"] is True and "без готовки и нагрева" in order
        assert cart["store"] == "Магнит Семейный" and cart["priceStore"] == "Пятёрочка"
        assert order.index("Магнит Семейный") < order.index("Пятёрочке")
        for term in ("синоним", "бренд", "фасовк", "карточк"):
            assert term in order
        expect(page.locator("#shared-cart .delivery-estimate")).to_contain_text("Пятёрочка")
        assert len(cart["portions"]) == len(cart["items"]) and all(len(row) == 9 for row in cart["portions"])
        page.get_by_role("button", name="Закрыть корзину").click()
        page.evaluate("""Object.defineProperty(navigator, 'clipboard', {configurable:true,
            value:{writeText:async text => window.sharedWeekUrl=text}})""")
        page.locator('.rw-options > summary').click()
        page.locator('[data-focus="share"]').click()
        page.wait_for_function("window.sharedWeekUrl")
        other = browser.new_page()
        try:
            other.goto(page.evaluate("window.sharedWeekUrl"))
            expect(other.locator("#receipt-week")).to_be_visible()
            assert saved(other)["week"] == current
        finally:
            other.close()
        page.locator('[data-focus="tab-menu"]').click()
        page.locator('[data-focus="swap-1"]').click()
        expect(dialog.get_by_role("status")).not_to_contain_text("Проверяем")
        choices = dialog.locator("option").evaluate_all("options => options.map(o => o.value)")
        replacement = page.evaluate("""([week, ids]) => {
            if (ids.some(id => !ReceiptWeekFood.recipes[id].coldReady)) throw Error('Hot meal in cold picker');
            const before = ReceiptWeekModel.evaluate(week).days[0].meals[1];
            for (const id of ids) {
                const trial = ReceiptWeekModel.preview(week,0,1,id,{matchPortion:true});
                if (!trial.ok || !ReceiptWeekModel.portionMatch(before,trial.week.days[0].meals[1]).closeNutrition ||
                    !ReceiptWeekModel.portionMatch(before,trial.week.days[0].meals[1]).similar ||
                    trial.changes.some(c => !ReceiptWeekModel.portionMatch(c.before,c.after).similar))
                    throw Error('Suggested replacement exceeds the portion or week limits');
            }
            const valid = ids.filter(id => ReceiptWeekModel.preview(week,0,1,id,{matchPortion:true}).ok);
            const initial = ReceiptWeekModel.evaluate(week).basket.totalKop;
            return valid.find(id => ReceiptWeekModel.preview(week,0,1,id,{matchPortion:true}).week.basket.totalKop !== initial) || valid[0];
        }""", [current, choices])
        assert replacement
        dialog.locator("select").select_option(replacement)
        dialog.locator(".rw-primary").click()
        changed = saved(page)["week"]
        assert changed["slots"][0][1] == replacement
        recalculated = page.evaluate("state => ReceiptWeekModel.evaluate(state)", changed)
        assert recalculated["ok"] and recalculated["basket"]["totalKop"] <= 280000
        page.reload()
        assert saved(page)["week"] == changed
        page.locator('[data-focus="swap-1"]').click()
        dialog.get_by_label("Показать все варианты").check()
        dialog.locator("select").select_option(current["slots"][0][1])
        dialog.locator(".rw-primary").click()
        assert saved(page)["week"] == current
        assert not errors, errors
    finally:
        page.close()
