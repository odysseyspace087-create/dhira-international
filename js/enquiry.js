import { products, markets, contact } from "./content";
import { media } from "./media";
import { describeProduct, renderPublished } from "./catalogue";

export function makeEnquiry(go, selectScene) {
  const form = document.querySelector("#enquiry");
  const fields = form.elements;
  const preview = document.querySelector("dialog");
  const status = form.querySelector(".status");
  const copy = preview.querySelector(".copy");
  const submit = form.querySelector("button[type=submit]");
  const grid = document.querySelector(".products");
  const diagonal =
    '<svg class="i diagonal" aria-hidden="true"><use href="#arrow"/></svg>';

  function render(list) {
    const selection = fields.product.value;
    grid.replaceChildren();
    fields.product.length = 1;
    for (const p of list) {
      const item = document.createElement("article");
      item.dataset.category = p.category || "";
      item.dataset.type = p.type;
      const src =
        p.url || window.embeddedProducts?.[p.id] || media(p.id + ".webp");
      item.innerHTML =
        '<div class="photo"><img loading="lazy" decoding="async" width="500" height="500"></div><h3></h3><p></p><button type="button" class="text-link">Enquire Now ' +
        diagonal +
        "</button>";
      const photo = item.querySelector("img");
      Object.assign(photo, { src, alt: p.alt || p.name });
      photo.onerror = () => {
        photo.hidden = true;
        photo.parentElement.classList.add("image-unavailable");
      };
      photo.onload = () => {
        photo.hidden = false;
        photo.parentElement.classList.remove("image-unavailable");
      };
      item.querySelector("h3").textContent = p.name;
      item.querySelector("p").textContent = p.description;
      item
        .querySelector("button")
        .setAttribute("aria-label", "Enquire about " + p.name);
      item.querySelector("button").onclick = () => {
        metric("product");
        fields.product.value = p.name;
        updateRequirements();
        fields.namedItem("name").focus({ preventScroll: true });
        go("#quote");
      };
      describeProduct(item, p);
      if (p.images) {
        const gallery = [src, ...p.images.split(/\s+/)];
        const next = document.createElement("button");
        let n = 0;
        next.type = "button";
        next.className = "text-link more-photos";
        next.textContent = "More images · " + gallery.length;
        next.onclick = () => {
          n = (n + 1) % gallery.length;
          item.querySelector("img").src = gallery[n];
          next.textContent = "Image " + (n + 1) + " of " + gallery.length;
        };
        item.append(next);
      }
      grid.append(item);
      fields.product.add(new Option(p.name, p.name));
    }
    fields.product.add(new Option("Other — specify below", "Other"));
    fields.product.value = selection;
  }
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search spices, grades or origins";
  search.setAttribute("aria-label", "Search spices, grades or origins");
  search.className = "spice-search";
  grid.before(search);
  const empty = document.createElement("p");
  empty.className = "spice-empty";
  empty.setAttribute("role", "status");
  grid.after(empty);
  const filterItems = () => {
    const filter =
      document.querySelector("[data-filter][aria-pressed=true]")?.dataset
        .filter || "all";
    for (const item of grid.children)
      item.hidden =
        (filter !== "all" &&
          item.dataset.type !== filter &&
          filter !== "category:" + item.dataset.category) ||
        !item.dataset.search.includes(search.value.trim().toLowerCase());
    empty.hidden = !!grid.querySelector("article:not([hidden])");
    if (!empty.hidden)
      empty.textContent = grid.children.length
        ? "No spices match these filters. Try another name or category."
        : "Contact us for the current spice selection.";
  };
  search.oninput = filterItems;
  if (window.dhiraSnapshot)
    renderPublished(window.dhiraSnapshot, render, bindFilters, fields, grid);
  else render(products);
  const online = /^https?:$/.test(location.protocol);
  const draft = new URLSearchParams(location.search).get("preview");
  const copyOnly = !online || draft !== null;
  let suggestedCountry = "";
  let countryEdited = false;
  form.addEventListener("reset", () => {
    countryEdited = false;
  });
  let connection;
  let metric = () => {};
  // A visitor can reach the form before window.load (especially on mobile).
  // Share one setup promise between the first submission and background load.
  function connect() {
    return (connection ??= import("./online.js")
      .then((m) =>
        m.connect({
          selectScene,
          form,
          fields,
          grid,
          status,
          render,
          draft,
          bindFilters,
          listen: (fn) => {
            metric = fn;
          },
        }),
      )
      .then((send) => {
        // The visitor may have picked a port before the optional fields loaded.
        syncDestination();
        return send;
      })
      .catch(() => {
        connection = null;
      }));
  }
  if (online) {
    if (document.readyState === "complete") connect();
    else window.addEventListener("load", connect, { once: true });
  }
  bindFilters();
  function bindFilters() {
    search.hidden = grid.children.length <= 6 && !search.value;
    for (const button of document.querySelectorAll("[data-filter]")) {
      button.onclick = () => {
        document
          .querySelectorAll("[data-filter]")
          .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
        filterItems();
      };
    }
    filterItems();
  }
  function syncDestination() {
    const selected = markets.findIndex(
      (m) =>
        m.name.toLowerCase() === fields.destination.value.toLowerCase().trim(),
    );
    suggestedCountry = markets[selected]?.country ?? "";
    if (fields.country && !countryEdited) fields.country.value = suggestedCountry;
    document.querySelectorAll(".map-labels").forEach((map) =>
      map.querySelectorAll(".market").forEach((el, i) => {
        el.classList.toggle("chosen", i === selected);
        el.setAttribute("aria-pressed", String(i === selected));
      }),
    );
    document
      .querySelectorAll(".static-map")
      .forEach((map) =>
        map
          .querySelectorAll(".route")
          .forEach((el, i) =>
            el.setAttribute("stroke", i === selected ? "#800823" : "#ab7621"),
          ),
      );
  }
  markets.forEach((m) => {
    document.querySelector("#ports").append(new Option(m.name, m.name));
  });
  // Map pins and the enquiry form share a single destination value.
  document.querySelectorAll(".map-labels").forEach((map) => {
    map.onclick = (e) => {
      const label = e.target.closest(".market");
      if (!label) return;
      const i = [...map.querySelectorAll(".market")].indexOf(label);
      if (!markets[i]) return;
      fields.destination.value = label.classList.contains("chosen")
        ? ""
        : markets[i].name;
      fields.destination.setCustomValidity("");
      syncDestination();
    };
  });
  function updateRequirements() {
    const other = fields.product.value === "Other";
    fields.message.required = other;
    fields.message.setCustomValidity(
      other && !fields.message.value.trim() ? "Please name the spice." : "",
    );
    form.querySelector("small").textContent = other
      ? "(please name the spice)"
      : "(optional)";
  }
  fields.product.onchange = updateRequirements;
  fields.destination.oninput = syncDestination;
  syncDestination();
  for (const [value, protocol] of [
    [contact.email, "mailto:"],
    [contact.phone, "tel:"],
  ]) {
    if (!value) continue;
    const link = document.createElement("a");
    link.className = "text-link";
    link.href = protocol + value;
    link.textContent = value;
    document.querySelector(".company-contacts").append(link);
  }
  const label = submit.querySelector("span");
  label.textContent = copyOnly ? "Copy Enquiry" : "Send Enquiry";
  if (copyOnly)
    status.textContent =
      draft !== null
        ? "Preview mode. Sending is disabled."
        : "Open the website to send your enquiry. You can copy it here.";
  form.oninput = (e) => {
    const f = e.target;
    // Clearing the optional country is also a deliberate choice.
    if (f === fields.country) countryEdited = true;
    if (f.required && f.type === "text")
      f.setCustomValidity(f.value.trim() ? "" : "Please enter a value.");
    if (f === fields.product || f === fields.message) updateRequirements();
  };
  function formValues() {
    const data = Object.fromEntries(new FormData(form));
    // A submission can start before the online module mounts its inputs.
    if (online && !fields.country) data.country = suggestedCountry;
    data.extra = Array.from(
      form.querySelectorAll(".additional > div"),
      (el) => {
        const [product, quantity, unit] = el.querySelectorAll("input,select");
        return {
          product: product.value,
          quantity: quantity.value,
          unit: unit.value,
        };
      },
    );
    return data;
  }
  function offerCopy(data, message) {
    preview.querySelector("p").textContent = message;
    preview.querySelector("pre").textContent = [
      "Dear Dhira International,",
      "",
      "Please quote for the following enquiry.",
      "Spice: " + data.product,
      "Quantity: " + data.quantity + " " + data.unit,
      "Destination: " + data.destination,
      ...data.extra.map((x) => x.product + " · " + x.quantity + " " + x.unit),
      ...[
        data.country,
        data.phone,
        data.grade,
        data.packagingPreference,
      ].filter(Boolean),
      data.message.trim(),
      "",
      data.name,
      data.company,
      data.email,
    ].join("\n");
    preview.querySelector(".copied").textContent = "";
    metric("preview");
    preview.showModal();
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    const data = formValues();
    if (copyOnly) return offerCopy(data, status.textContent);
    submit.disabled = true;
    label.textContent = "Sending…";
    status.textContent = "Sending…";
    try {
      const send = await connect();
      const result = await send?.(data);
      if (!result) {
        status.textContent =
          "Unable to connect. Nothing was sent. Copy your details or try again later.";
        return offerCopy(data, status.textContent);
      }
      if (result.error) {
        status.textContent = result.error;
        return;
      }
      // Keep edits made while the server was processing the previous request.
      // The online module may have just added empty optional inputs.
      const unchanged = Object.entries(formValues()).every(
        ([key, value]) =>
          JSON.stringify(value) === JSON.stringify(data[key] ?? ""),
      );
      if (unchanged) {
        form.reset();
        updateRequirements();
        syncDestination();
      }
      status.textContent =
        "Thank you. We received your enquiry • " + result.ref;
    } catch {
      status.textContent =
        "Unable to confirm delivery. Your details are still here. Please try again.";
    } finally {
      label.textContent = "Send Enquiry";
      submit.disabled = false;
    }
  };
  submit.disabled = false;
  copy.onclick = async () => {
    const content = preview.querySelector("pre");
    try {
      await navigator.clipboard.writeText(content.textContent);
      preview.querySelector(".copied").textContent =
        "Enquiry copied to clipboard.";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(content);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      preview.querySelector(".copied").textContent =
        "Text selected. Use Copy on your device.";
    }
  };
  preview
    .querySelectorAll(".edit,.close")
    .forEach((b) => (b.onclick = () => preview.close()));
  return syncDestination;
}
