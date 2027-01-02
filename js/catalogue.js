const create = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};

export function catalogueControls(grid) {
  const tools = document.querySelector(".spice-tools");
  const search = tools.querySelector("input");
  const count = tools.querySelector('[role="status"]');
  const [prev, next] = tools.querySelectorAll("button");
  const pages = document.querySelector(".spice-pagination");
  const empty = document.querySelector(".spice-empty");
  const pageSize = 6;
  let page = 0;
  let matches = [];

  function showPage(index, fromBottom = false) {
    const total = Math.ceil(matches.length / pageSize);
    page = Math.max(0, Math.min(index, total - 1));
    const start = page * pageSize;
    const shown = new Set(matches.slice(start, start + pageSize));
    for (const item of grid.children) item.hidden = !shown.has(item);
    count.textContent = (total > 1 ? (start + 1) + "–" + (start + shown.size) + " of " : "") +
      matches.length + (matches.length === 1 ? " spice" : " spices");
    prev.hidden = next.hidden = pages.hidden = total <= 1;
    prev.disabled = page === 0;
    next.disabled = page === total - 1;
    pages.replaceChildren();
    if (total > 1) {
      for (let n = 0; n < total; n++) {
        const button = create("button", n + 1);
        button.type = "button";
        button.setAttribute("aria-label", "Spice page " + (n + 1));
        button.setAttribute("aria-controls", grid.id);
        if (page === n) button.setAttribute("aria-current", "page");
        button.onclick = () => showPage(n, true);
        pages.append(button);
      }
    }
    if (fromBottom) {
      tools.scrollIntoView({block:"start", behavior:"instant"});
      const first = grid.querySelector("article:not([hidden])");
      first.tabIndex = -1;
      first.focus({preventScroll:true});
    }
  }

  function filterItems(index) {
    const filter = document.querySelector("[data-filter][aria-pressed=true]")?.dataset.filter || "all";
    const query = search.value.trim().toLowerCase().replace(/\s+/g, " ");
    const items = [...grid.children].filter(({dataset: d}) =>
      filter === "all" || d.type === filter || "category:" + d.category === filter);
    // Prefer names so "Til" finds sesame, not incidental mentions of lentils.
    matches = items.filter(item => item.dataset.names.includes(query));
    if (!matches.length) matches = items.filter(item => item.dataset.search.includes(query));
    empty.hidden = matches.length > 0;
    empty.textContent = grid.children.length
      ? "No spices match these filters. Try another name or category."
      : "Contact us for the current spice selection.";
    showPage(index);
  }

  search.oninput = () => filterItems(0);
  prev.onclick = () => showPage(page - 1);
  next.onclick = () => showPage(page + 1);
  return function bindFilters() {
    tools.hidden = grid.children.length <= pageSize && !search.value;
    const filters = document.querySelectorAll("[data-filter]");
    for (const button of filters) {
      button.onclick = () => {
        filters.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
        filterItems(0);
      };
    }
    filterItems(page);
  };
}

export function describeProduct(item, p) {
  const specs = [
    ["SKU", p.sku],
    ["HS code", p.hsCode],
    ["Origin", p.origin],
    ["Variety", p.variety],
    ["Grade", p.grade],
    ["Colour", p.color],
    ["Moisture", p.moisture && p.moisture + "%"],
    ["Purity", p.purity && p.purity + "%"],
    ["Packaging", p.packagingPreference],
    ["Specifications", p.specifications],
    ["Certification", p.certification],
  ].filter(([, v]) => v);
  const extra = [
    p.category,
    p.minimum && "Minimum " + p.minimum + " " + p.unit,
    p.available == null
      ? ""
      : p.available
        ? "In stock"
        : "Confirm availability",
  ].filter(Boolean);
  const name = item.querySelector("h3");
  if (p.localName)
    name.before(create("span", p.localName === p.name ? "" : p.localName, "local-name"));
  if (p.featured === "Yes")
    name.before(create("span", "Featured", "featured-label"));
  if (extra.length) name.after(create("span", extra.join(" · "), "spice-meta"));
  if (specs.length || p.certificateUrl) {
    const panel = create("details", null, "spice-details");
    panel.append(create("summary", "Product details"));
    const dl = create("dl");
    for (const [label, value] of specs)
      dl.append(create("dt", label), create("dd", value));
    panel.append(dl);
    if (p.certificateUrl)
      panel.append(
        Object.assign(create("a", "View certificate ↗"), {
          href: p.certificateUrl,
          target: "_blank",
          rel: "noopener noreferrer",
        }),
      );
    item.querySelector("button").before(panel);
  }
  item.dataset.names = [p.name, p.localName].join("\n").toLowerCase();
  item.dataset.search = [
    p.category,
    p.description,
    ...specs.map((x) => x[1]),
  ]
    .join(" ")
    .toLowerCase();
}
export function renderPublished(rows, render, bindFilters, fields, grid) {
  const savedFilter = document.querySelector("[data-filter][aria-pressed=true]")
    ?.dataset.filter;
  document
    .querySelectorAll('[data-filter^="category:"],#ports [data-custom]')
    .forEach((x) => x.remove());
  for (const { kind, data: d } of rows) {
    if (kind === "categories") {
      const button = create("button", d.name);
      button.type = "button";
      button.dataset.filter = "category:" + d.name;
      button.setAttribute("aria-pressed", "false");
      document.querySelector(".filters").append(button);
    }
    if (kind === "markets") {
      const ports = document.querySelector("#ports");
      if (
        !Array.from(ports.options).some(
          (o) => o.value.toLowerCase() === d.name.toLowerCase(),
        )
      ) {
        const option = new Option(d.description || d.name, d.name);
        option.dataset.custom = "true";
        ports.append(option);
      }
    }
  }
  const list = rows
    .filter((r) => r.kind === "products")
    .map(({ data: d }) => ({
      ...d,
      id: d.image,
      url: /^(https:|\/api\/|static\/)/.test(d.image) ? d.image : null,
    }));
  const update = () => {
    const prior = fields.product.value;
    render(list);
    if (prior && !fields.product.value) {
      fields.product.add(new Option(prior, prior));
      fields.product.value = prior;
    }
    bindFilters();
    const filters = [...document.querySelectorAll("[data-filter]")];
    const selected =
      filters.find((x) => x.dataset.filter === savedFilter) || filters[0];
    if (selected.getAttribute("aria-pressed") !== "true") selected.click();
  };
  if (grid.contains(document.activeElement)) {
    const after = () => {
      if (!grid.contains(document.activeElement)) {
        grid.removeEventListener("focusout", blur);
        update();
      }
    };
    const blur = () => queueMicrotask(after);
    grid.addEventListener("focusout", blur);
  } else update();
  const script = document.getElementById("catalogue-data") || create("script");
  script.id = "catalogue-data";
  script.type = "application/ld+json";
  script.textContent = productSchema(list, location.href);
  if (!script.isConnected) document.head.append(script);
}
export function productSchema(list, origin) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: list.map((p, i) => {
      const image =
        p.url || (/^(https:|static\/)/.test(p.image) ? p.image : undefined);
      return {
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Product",
          name: p.seoTitle || p.name,
          alternateName: p.localName !== p.name ? p.localName : undefined,
          description: p.seoDescription || p.description,
          sku: p.sku,
          category: p.category,
          image: image && origin ? new URL(image, origin).href : image,
        },
      };
    }),
  }).replaceAll("<", "\\u003c");
}
