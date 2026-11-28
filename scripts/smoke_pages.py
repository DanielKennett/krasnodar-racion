"""Exercise a Pages artifact under a repository URL with Chromium and Playwright."""

import argparse
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import parse_qs, quote, urlsplit

from playwright.sync_api import expect, sync_playwright
from smoke_receipt_week import check_receipt_week
from smoke_published import check_published_cold
from smoke_design import check_editorial_goals


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_yandex_handoff(browser, base):
    for width in (390, 1180):
        page = browser.new_page(viewport={"width": width, "height": 840})
        page.goto(base)
        page.evaluate("""() => {
            const catalog = {store:'magnit',branch:'992369',address:'Краснодар, Московская, 142',
                checkedAt:'2026-11-28T08:00:00Z',products:[
                  {id:'rice',ingredientId:'rice',name:'Рис фасованный',unit:'pack',gramsPerPack:500,
                   priceKop:8000,available:true,promotion:{kind:'public',regularPriceKop:10000,salePriceKop:8000}},
                  {id:'treat',name:'Батончик тестовый',unit:'pack',gramsPerPack:50,priceKop:5000,available:true},
                  {id:'curd',ingredientId:'curd',name:'Творог',unit:'pack',gramsPerPack:180,priceKop:6000,available:false}
                ]};
            RetailShop.catalog=async()=>catalog;
            const area=document.createElement('section'); area.id='checkout-test'; document.body.append(area);
            DeliveryHandoff.render(area,[{id:'rice',name:'Рис',grams:601},{id:'curd',name:'Творог',grams:180},
                {id:'egg',name:'Купленные яйца',grams:120}],
                {stores:['Магнит'],retailBranch:'992369',resultBought:['egg'],budget:2800,
                 hasLimit:true,kcalLimit:1500,hasMacros:true,macroLimits:{protein:{min:'160'}},
                 retailExtras:{'magnit/992369':{treat:1}}},
                Array.from({length:7},(_,i) => ({kcalLimit:i === 6 ? 1700 : 1500,
                    meals:[{servings:2,ingredients:[{id:'curd',name:'Творог',grams:2*(i+1)}]}]})));
        }""")
        area = page.locator("#checkout-test")
        expect(area.locator("select")).to_have_value("eda")
        request = area.get_by_label("Запрос для Яндекс Еды")
        expect(request).to_be_attached()
        text = request.input_value().replace("\u00a0", " ").replace("\u202f", " ")
        for term in ("Рис фасованный", "2 уп.", "Батончик тестовый", "Творог", "180 г", "2 800", "Московская, 142", "Магнит Семейный", "Пятёрочке"):
            assert term in text, (term, text)
        assert "Купленные яйца" not in text
        assert "1/2/3/4/5/6/7" in text and "1 700" in text
        expect(area.locator(".delivery-estimate")).to_contain_text("210,00")
        storefront = area.get_by_role("link", name="Открыть Магнит в Яндекс Еде")
        expect(storefront).to_have_count(0)
        area.locator("select").select_option("magnit")
        expect(area.locator("[data-alice-task]")).to_be_visible()
        assert "Рис фасованный" in request.input_value() and "Магнит Семейный" in request.input_value()
        lookup = area.locator("details").filter(has=page.get_by_text("Найти товары в Яндекс Еде", exact=True))
        lookup.locator("summary").click()
        expect(lookup.get_by_role("link")).to_have_count(2)
        rice = lookup.get_by_role("link", name="Рис фасованный", exact=True)
        search_url = urlsplit(rice.get_attribute("href"))
        assert search_url.path == "/retail/magnit_celevaya" and search_url.hostname == "eda.yandex.ru"
        assert parse_qs(search_url.query) == {"query": ["Рис фасованный"]}
        rice_row = lookup.get_by_role("listitem").filter(has_text="Рис фасованный")
        expect(rice_row).to_contain_text("2 уп.")
        expect(rice_row).to_contain_text("160,00")
        area.locator("select").select_option("lavka")
        lavka = area.get_by_role("link", name="Передать заказ в Лавку")
        expect(lavka).to_be_visible()
        expect(storefront).to_have_count(0)
        expect(lookup).to_have_count(0)
        lavka_params=parse_qs(urlsplit(lavka.get_attribute("href")).query)
        assert lavka_params.get("alice_apps") and "Батончик тестовый" in json.loads(lavka_params["alice_deeplink"][0])["text"]
        area.locator("select").select_option("eda")
        launch = area.get_by_role("link", name="Скопировать и открыть «Действуй!»")
        expect(launch).to_be_visible()
        assert "160 г" in text and "1 500" in text
        page.evaluate("""Object.defineProperty(navigator,'clipboard',
            {configurable:true,value:{writeText:async()=>{throw new Error('Permission denied');}}})""")
        page.route("https://alice.yandex.ru/**", lambda route: route.fulfill(body="Alice"))
        launch.click()
        expect(request).to_be_visible()
        assert page.url == base
        page.evaluate("""Object.defineProperty(navigator,'clipboard',
            {value:{writeText:async text=>sessionStorage.setItem('copied-order',text)}})""")
        launch.click()
        page.wait_for_url("https://alice.yandex.ru/**")
        url = urlsplit(page.url)
        assert url.hostname == "alice.yandex.ru" and parse_qs(url.query).get("space") == ["agentic"]
        assert "alice_deeplink" not in parse_qs(url.query)
        page.go_back()
        copied = page.evaluate("sessionStorage.getItem('copied-order')")
        assert copied.replace("\u00a0", " ").replace("\u202f", " ") == text
        page.close()


def check_cooking_tools(browser, base):
    page = browser.new_page(viewport={"width":390,"height":844})
    page.goto(base + "#edge-check")
    expect(page.get_by_text("Эта вкладка не видит расширение.", exact=False)).to_be_visible()
    page.goto(base + "#recipes")
    expect(page.get_by_role("dialog", name="Каталог рецептов")).to_be_visible()
    page.get_by_label("Время до подачи").select_option("10")
    expect(page.locator(".catalog-card").first).to_be_visible()
    page.get_by_label("Время до подачи").select_option("")
    page.get_by_role("button",name="Закрыть каталог").click()
    expect(page).to_have_url(base)
    page.evaluate("""()=>{Object.assign(state,{step:8,equipment:['Духовка'],grillPrepDays:2});render()}""")
    expect(page.get_by_role("radio",name="На 2 дня")).to_be_checked()
    page.get_by_role("button",name="Сковорода на плите",exact=True).click()
    page.locator('body > .app-bottom-nav [data-app-tab="recipes"]').click()
    tool = page.get_by_label("Техника",exact=True)
    expect(tool).to_have_value("mine")
    tool.select_option("Духовка")
    page.locator("#catalog-query").fill("тосты с тунцом")
    expect(page.locator(".catalog-card")).to_have_count(1)
    tool.select_option("Сковорода на плите")
    expect(page.locator(".catalog-card")).to_have_count(0)
    page.get_by_role("button",name="Закрыть каталог").click()
    page.evaluate("""()=>{Object.assign(state,{step:10,adults:1,children:0,stores:[],budget:10000,
        diet:'all',meals:['breakfast','lunch','dinner']});save();render()}""")
    page.get_by_role("button",name="Заготовки",exact=True).click()
    expect(page.locator(".grill-session")).to_have_count(4)
    page.get_by_role("radio",name="В день еды").check()
    expect(page.locator(".grill-session")).to_have_count(7)
    page.get_by_role("radio",name="На 3 дня").check()
    page.reload()
    expect(page.locator(".grill-session")).to_have_count(3)
    page.close()


def check_optional_favorites(browser, base):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.goto(base + "?quiz=1")
    page.evaluate("""() => {Object.assign(state, {step: 6, adults: 1, stores: [], budget: 2800,
        hasLimit: true, kcalLimit: 1500}); save(); render()}""")
    for step in (6, 7, 8):
        assert page.evaluate("state.step") == step
        page.get_by_role("button", name="Далее", exact=True).click()
    assert page.evaluate("state.likes.length + state.dislikes.length") == 0
    page.get_by_label("Дни с читмилом").select_option("2")
    page.get_by_label("Добавлять вкусняшку на перекус").check()
    page.locator("#favorite-query").fill("несуществующее блюдо")
    submit = page.get_by_role("button", name="Подобрать рацион")
    expect(submit).to_be_enabled()
    submit.click()
    week = page.get_by_role("heading", name="Моя неделя")
    expect(week).to_be_visible()
    expect(page.locator(".days .treat-day")).to_have_count(2)
    page.locator(".days .treat-day").first.click()
    page.get_by_role("button", name="Выбрать блюдо для читмила").click()
    page.locator("#favorite-query").fill("шакшука")
    page.locator('[data-favorite-option="shakshuka"]').click()
    page.get_by_role("button", name="Пересчитать меню").click()
    expect(week).to_be_visible()
    page.reload()
    expect(week).to_be_visible()
    assert page.evaluate("""() => state.savedWeekMenu.result.days.flatMap(day => day.meals)
        .filter(meal => meal.isTreatMeal).map(meal => meal.id)""") == ["shakshuka"] * 2
    page.get_by_role("button", name="Настроить читмилы и перекусы").click()
    page.locator('[data-remove-favorite="shakshuka"]').click()
    page.get_by_role("button", name="Пересчитать меню").click()
    expect(week).to_be_visible()
    page.reload()
    expect(week).to_be_visible()
    expect(page.locator(".days .treat-day")).to_have_count(2)
    assert page.evaluate("""() => state.favoriteMealIds.length === 0 && state.savedWeekMenu.result.days.every(day =>
        day.meals.every(meal => !meal.isTreatMeal) && day.meals.some(meal => meal.type === 'snack'))""")
    # Older saved plans could pin a taste-card like even with an empty favorites list.
    page.evaluate("""() => {state.likes = ['shakshuka'];
        const saved = state.savedWeekMenu;
        saved.key = JSON.stringify({...JSON.parse(saved.key), likes: state.likes});
        saved.result.favoriteMealIds = state.likes;
        save()}""")
    page.reload()
    expect(week).to_be_visible()
    assert page.evaluate("state.savedWeekMenu.result.favoriteMealIds") == []
    page.close()


def check_catalog_refresh(browser, base):
    page = browser.new_page()
    page.goto(base)
    page.get_by_role("button", name="Магнит", exact=True).click()
    page.locator("#retail-branch").select_option("992369")
    page.get_by_role("button", name="Готовая еда", exact=True).click()
    origin = page.locator("#ready-origin")
    expect(origin).to_contain_text("Последняя сверка")
    page.evaluate("""async () => {
        const branch=await RetailShop.catalog(state);
        RetailShop.catalog=async()=>({...branch,lastRefreshAt:'2030-02-03T09:05:00Z'});
        window.dispatchEvent(new Event('online'));
    }""")
    expect(origin).to_contain_text("03.02.2030")
    expect(origin).to_contain_text("12:05")
    page.close()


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
            check_yandex_handoff(browser, base)
            check_cooking_tools(browser, base)
            check_optional_favorites(browser, base)
            check_receipt_week(browser, base)
            check_published_cold(browser, base)
            check_editorial_goals(browser, base)
            check_catalog_refresh(browser, base)
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", type=Path, help="Directory produced by build_pages.py")
    smoke(parser.parse_args().site.resolve(strict=True))
    print("Pages smoke passed for both entry routes, catalogs, workers, delivery and stock notifications.")
