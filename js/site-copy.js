const one = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
function copy(region, d) {
  if (!region) return;
  const heading = region.querySelector("h1,h2");
  const label = region.querySelector(".kicker");
  if (label && d.kicker) label.textContent = d.kicker;
  if (heading && d.heading)
    heading.firstChild.textContent =
      d.heading + (d.section === "Catalogue" ? " " : "");
  if (heading && d.emphasis)
    heading.querySelector("em").textContent = d.emphasis;
  const p = region.querySelector("p");
  if (p && d.description) p.textContent = d.description;
  const link = region.querySelector("a,button");
  if (link && d.cta) link.firstChild.textContent = d.cta + " ";
  if (link?.tagName === "A" && d.target) link.href = d.target;
}
export function applyWebsite(rows) {
  all("[data-site-text]").forEach(
    (n) => (n.firstChild.textContent = n.dataset.siteText + " "),
  );
  all("[data-site-href]").forEach((n) => (n.href = n.dataset.siteHref));
  all("[data-site-src]").forEach((n) => {
    n.src = n.dataset.siteSrc;
    n.alt = n.dataset.siteAlt;
  });
  all("[data-site-added]").forEach((n) => n.remove());
  const description = one("meta[name=description]");
  if (window.dhiraDefaultSEO) {
    document.title = window.dhiraDefaultSEO[0];
    description.content = window.dhiraDefaultSEO[1];
    all('link[rel=canonical],meta[property^="og:"]').forEach((n) => n.remove());
  }
  for (const { kind, data: d } of rows) {
    if (kind === "website/animation") {
      copy(all(".stories .story")[d.chapter - 1], d);
      if (d.chapter === "7") copy(one("#markets .story"), d);
    }
    if (kind === "website") {
      if (d.section === "Footer")
        one(".footer-name").textContent = d.description;
      if (d.section === "Catalogue") {
        const region = one(".range-heading > div");
        copy(region, d);
        const p =
          region.querySelector("p") ||
          region.appendChild(document.createElement("p"));
        p.textContent = d.description;
      }
      if (d.section === "About") {
        copy(one(".about-content"), d);
        if (d.detail) one(".about-content p+p").textContent = d.detail;
        if (d.image)
          Object.assign(one(".about-inner img"), { src: d.image, alt: d.alt });
      }
      if (d.section === "Quote") {
        copy(one(".quote-heading"), d);
        const contacts = one(".company-contacts");
        if (d.email || d.phone) contacts.replaceChildren();
        for (const [prefix, value] of [
          ["mailto:", d.email],
          ["tel:", d.phone],
        ]) {
          if (value)
            contacts.append(
              Object.assign(document.createElement("a"), {
                className: "text-link",
                href: prefix + value,
                textContent: value,
              }),
            );
        }
      }
    }
    if (kind === "seo") {
      all('link[rel=canonical],meta[property^="og:"]').forEach((n) =>
        n.remove(),
      );
      document.title = d.name;
      description.content = d.description;
      if (d.canonical)
        document.head.append(
          Object.assign(document.createElement("link"), {
            rel: "canonical",
            href: d.canonical,
          }),
        );
      for (const [key, content] of Object.entries({
        title: d.socialTitle || d.name,
        description: d.description,
        image: d.socialImage,
      })) {
        if (!content) continue;
        const tag = document.createElement("meta");
        tag.setAttribute("property", "og:" + key);
        tag.content = content;
        document.head.append(tag);
      }
    }
  }
}
export function overlay(rows, draft) {
  const { kind, original } = draft;
  const remaining = rows.filter((x) => {
    if (x.kind !== kind) return true;
    if (kind === "seo") return false;
    const key =
      kind === "website"
        ? "section"
        : kind === "website/animation"
          ? "chapter"
          : "name";
    return x.data[key] !== original?.[key] && x.data[key] !== draft.data[key];
  });
  if (kind === "products") remaining.unshift(draft);
  else remaining.push(draft);
  return remaining;
}
