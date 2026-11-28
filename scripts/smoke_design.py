"""Check compact layouts, all main navigation paths, the calculator and explicit diary."""

from playwright.sync_api import expect


def check_editorial_goals(browser, base):
    for width in (320, 390, 768, 1440):
        page = browser.new_page(viewport={"width": width, "height": 844}, has_touch=width < 800)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        try:
            page.goto(base + "?week=2026-11-28&variant=varied")
            nav = page.locator("body > .app-bottom-nav")
            expect(nav.get_by_role("button")).to_have_count(4)
            assert page.locator(".rw-meal > img").count() == 4
            assert all(src.endswith(".svg") for src in page.locator(".rw-meal > img").evaluate_all("nodes => nodes.map(n => n.src)"))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert page.locator("#receipt-week h1").evaluate("e => parseFloat(getComputedStyle(e).fontSize)") <= 24
            for button in nav.get_by_role("button").all():
                box = button.bounding_box()
                assert box["height"] >= 44 and box["width"] >= 44
            nav.locator('[data-app-tab="recipes"]').click()
            expect(page.locator("#recipe-catalog")).to_be_visible()
            assert page.locator("#recipe-catalog .catalog-scroll").evaluate("e => e.scrollWidth <= e.clientWidth")
            page.locator('#recipe-catalog [data-app-tab="goals"]').click()
            expect(page.locator("#goals-page")).to_be_visible()
            expect(page.locator("#recipe-catalog")).not_to_be_visible()
            expect(page.locator("#goals-total")).to_have_text("Пока нет отмеченных дней")
            form = page.locator("#goals-form")
            form.locator('[name="sex"]').select_option("male")
            for name, value in [("height", "180"), ("weight", "80"), ("age", "30")]:
                form.locator('[name="' + name + '"]').fill(value)
            expect(page.locator("#goals-estimate")).to_contain_text("2\u00a0136 ккал")
            form.get_by_role("button", name="Сохранить цель").click()
            log = page.locator("#goals-log")
            log.locator('[name="intake"]').fill("1500")
            log.get_by_role("button", name="Учесть день").click()
            expect(page.locator("#goals-total")).to_contain_text("636 ккал")
            log.get_by_role("button", name="Учесть день").click()
            expect(page.locator("#goals-history li")).to_have_count(1)
            page.reload()
            expect(page.locator('#goals-form [name="weight"]')).to_have_value("80")
            expect(page.locator("#goals-total")).to_contain_text("636 ккал")
            page.locator('#goals-form [name="weight"]').fill("90")
            page.get_by_role("button", name="Сохранить цель").click()
            expect(page.locator("#goals-total")).to_contain_text("636 ккал")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            page.locator("#goals-history button").click()
            expect(page.locator("#goals-history li")).to_have_count(0)
            nav.locator('[data-app-tab="purchases"]').click()
            expect(page.locator('[data-focus="tab-cart"]')).to_have_attribute("aria-pressed", "true")
            page.get_by_role("link", name="Передать корзину в доставку").click()
            expect(page.locator("#shared-cart")).to_be_visible()
            page.locator('#shared-cart [data-app-tab="menu"]').click()
            expect(page.locator("#shared-cart")).not_to_be_visible()
            expect(page.locator('[data-focus="tab-menu"]')).to_have_attribute("aria-pressed", "true")
            assert not errors, errors
            if width == 320:
                page.goto(base + "?quiz=1")
                for step in range(10):
                    page.evaluate("step => {state.step=step; render()}", step)
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Quiz step " + str(step)
                page.evaluate("() => {state.step=6; render()}")
                assert page.locator(".taste-card img").get_attribute("src").endswith(".svg")
        finally:
            page.close()
