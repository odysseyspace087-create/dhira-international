const create = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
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
  item.dataset.search = [
    p.name,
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
    selected.click();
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
          description: p.seoDescription || p.description,
          sku: p.sku,
          category: p.category,
          image: image && origin ? new URL(image, origin).href : image,
        },
      };
    }),
  }).replaceAll("<", "\\u003c");
}
