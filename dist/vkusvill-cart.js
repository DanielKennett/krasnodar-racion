(function (root) {
  "use strict";
  const products = typeof module !== "undefined" ? require("./vkusvill-products.js") : VKUSVILL_PRODUCTS;
  const format = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
  function pack(shopping) {
    const items = [];
    const missing = [];
    for (const entry of shopping) {
      const product = products[entry.id];
      if (!product || !Number.isFinite(entry.grams) || entry.grams <= 0) {
        missing.push(entry.name);
        continue;
      }
      const bulk = product.unit === "кг";
      const requested = bulk ? Math.ceil(entry.grams / 10) / 100 : Math.ceil(entry.grams / product.grams);
      const quantity = Math.min(40, requested);
      if (quantity < requested) missing.push(`${product.name} — ещё ${format.format(requested - quantity)} ${product.unit}`);
      items.push({ product, quantity });
    }
    return { items, missing };
  }
  function elem(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function phoneLink(form, products) {
    const box = elem("div", "", "cart-share");
    const button = elem("button", "Получить ссылку для телефона", "cart-share-button");
    button.type = "button";
    const field = elem("input", "", "delivery-text");
    field.type = "url";
    field.readOnly = true;
    field.hidden = true;
    field.setAttribute("aria-label", "Ссылка на корзину для телефона");
    const status = elem("span", "", "fine");
    status.setAttribute("role", "status");
    box.append(button, field, status);
    button.addEventListener("click", async () => {
      button.disabled = true;
      if (!field.value) {
        status.textContent = "ВкусВилл собирает ссылку…";
        try {
          const response = await fetch(form.action, {
            method: "POST",
            headers: { Accept: "application/json" },
            credentials: "omit",
            body: new URLSearchParams({ products }),
          });
          if (!response.ok) throw new Error("Cart unavailable");
          field.value = (await response.json()).url;
          field.hidden = false;
          button.textContent = "Скопировать ссылку";
        } catch {
          status.textContent = "Не удалось получить ссылку. Попробуй ещё раз или выбери другую доставку.";
          button.disabled = false;
          return;
        }
      }
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = "Ссылка скопирована. Её можно отправить на телефон.";
      } catch {
        field.focus();
        field.select();
        status.textContent = "Скопируй выделенную ссылку и открой её на телефоне.";
      }
      button.disabled = false;
    });
    return box;
  }
  function cartForm(container, items) {
    const form = document.createElement("form");
    form.action = location.protocol === "file:" ? "http://127.0.0.1:4173/api/vkusvill-cart" : "/api/vkusvill-cart";
    form.method = "POST";
    form.target = "_blank";
    form.rel = "noopener noreferrer";
    const data = document.createElement("input");
    data.type = "hidden";
    data.name = "products";
    data.value = JSON.stringify(items.map(({product, quantity}) => ({id: product.id, q: quantity})));
    const button = elem("button", "Открыть готовую корзину", "primary cart-open");
    button.type = "submit";
    form.append(data, button);
    container.append(form, phoneLink(form, data.value));
  }
  function render(container, shopping) {
    const { items, missing } = pack(shopping);
    if (!items.length) {
      container.append(elem("p", "Нет продуктов для передачи. Выбери другой сервис или проверь список покупок.", "note"));
      return;
    }
    if (!root.RetailShop?.staticCatalog) cartForm(container, items);
    const details = elem("details", "", "cart-products");
    details.append(elem("summary", `Товары и упаковки · ${items.length}`));
    const list = document.createElement("ul");
    for (const {product, quantity} of items) {
      const line = document.createElement("li");
      const label = elem("a", product.name);
      label.href = product.url;
      label.target = "_blank";
      label.rel = "noopener noreferrer";
      const unit = elem("b", `${format.format(quantity)} ${product.unit}`);
      line.append(label, unit);
      if (product.edible) line.append(elem("small", `Для рецептов ≈ ${format.format(product.grams)} г на упаковку.`));
      list.append(line);
    }
    details.append(list);
    container.append(details);
    if (missing.length) container.append(elem("p", `Добавь отдельно: ${missing.join(", ")}.`, "note"));
    container.append(elem("p","Бюджет меню рассчитан по весу в рецептах. В корзине целые упаковки, поэтому чек может быть выше. Проверь состав и наличие по адресу доставки.", "note"));
  }
  root.VkusvillCart = {render,pack};
  if (typeof module !== "undefined") module.exports = {pack};
})(typeof window !== "undefined" ? window : globalThis);
