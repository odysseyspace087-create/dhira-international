import { renderPublished } from "./catalogue";
import { applyWebsite, overlay } from "./site-copy";
export function connect({
  selectScene,
  form,
  fields,
  grid,
  status,
  draft: id,
  render,
  bindFilters,
  listen,
}) {
  function post(body) {
    return fetch("/api/business", {
      keepalive: body.op === "metric",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout?.(18000),
    });
  }
  function metric(event, value = 1, route) {
    if (window.dhiraMetrics && !location.search.includes("preview="))
      post({
        op: "metric",
        event,
        route,
        browser: /Edg/.test(navigator.userAgent)
          ? "Edge"
          : /Firefox/.test(navigator.userAgent)
            ? "Firefox"
            : /Chrome/.test(navigator.userAgent)
              ? "Chrome"
              : /Safari/.test(navigator.userAgent)
                ? "Safari"
                : "Other",
        source: !document.referrer
          ? "Direct"
          : document.referrer.startsWith(location.origin + "/")
            ? "Internal"
            : "External",
        device: innerWidth < 768 ? "Mobile" : "Desktop",
        value,
      }).catch(() => {});
  }
  listen(metric);
  if (window.dhiraMetrics && !location.search.includes("preview=")) {
    const seen = new Set();
    const problem = (event, route) => {
      const key = event + ":" + route;
      if (seen.size >= 8 || seen.has(key)) return;
      seen.add(key);
      metric(event, 1, route);
    };
    window.addEventListener(
      "error",
      (e) => {
        const tag = e.target?.tagName?.toLowerCase();
        problem(tag ? "assetError" : "error", tag || "runtime");
      },
      true,
    );
    window.addEventListener("unhandledrejection", () =>
      problem("error", "runtime"),
    );
    metric("open");
  }
  form
    .querySelector(".submission")
    .insertAdjacentHTML(
      "beforebegin",
      '<details class="full extras"><summary>More spices and export preferences (optional)</summary><label>Destination country<input name=country maxlength=100></label><label>Phone or WhatsApp<input name=phone type=tel autocomplete=tel maxlength=32></label><label>Grade<input name=grade maxlength=180></label><label>Packaging<input name=packagingPreference maxlength=180></label><input hidden tabindex=-1 name=website autocomplete=off><div class=additional></div><button class=text-link type=button>Add another spice</button></details>',
    );
  const extras = form.querySelector(".additional");
  form.querySelector(".extras button").onclick = () => {
    if (extras.children.length >= 19) return;
    const line = document.createElement("div");
    line.innerHTML =
      "<label>Additional spice<input list=spice-options required maxlength=180></label><label>Quantity<input type=number min=0.01 step=any required></label><label>Unit<select><option>kg</option><option>tonnes</option><option>lb</option><option>g</option></select></label><button class=text-link type=button>Remove</button>";
    line.querySelector("button").onclick = () => line.remove();
    extras.append(line);
    line.querySelector("input").focus();
  };
  form.addEventListener(
    "invalid",
    (event) => {
      if (event.target.closest(".extras"))
        form.querySelector(".extras").open = true;
    },
    true,
  );
  form.addEventListener("reset", () => extras.replaceChildren());
  form.addEventListener("input", () => metric("formStart"), { once: true });
  document.addEventListener("click", (e) => {
    if (e.target.closest(".play-journey")) metric("play");
    if (e.target.closest('a[href="#quote"]')) metric("quoteClick");
    if (e.target.closest('a[href="#spices"]')) metric("explore");
  });
  let challengeKey, challenge, widget, loading;
  const challengeBox = document.createElement("div");
  challengeBox.className = "full";
  function verificationFailed() {
    loading = false;
    challenge = "";
    metric("assetError", 1, "verification");
    status.textContent =
      "Verification unavailable. Your details are still here. Try again later.";
  }
  function challengeStart() {
    if (!challengeKey || widget != null || loading) return;
    form.querySelector(".submission").before(challengeBox);
    loading = true;
    const render = () => {
      try {
        widget = window.turnstile.render(challengeBox, {
          sitekey: challengeKey,
          action: "enquiry",
          "response-field": false,
          callback: (t) => {
            challenge = t;
          },
          "expired-callback": () => {
            challenge = "";
          },
          "error-callback": verificationFailed,
        });
        loading = false;
      } catch {
        verificationFailed();
      }
    };
    if (window.turnstile) return render();
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = render;
    script.onerror = verificationFailed;
    document.head.append(script);
  }
  if (id) {
    const banner = document.createElement("div");
    banner.className = "draft-banner";
    banner.setAttribute("role", "status");
    banner.textContent = "Loading saved preview…";
    document.body.append(banner);
  } else form.addEventListener("focusin", challengeStart);

  async function load() {
    try {
      const response = await fetch("/api/business", {
        signal: AbortSignal.timeout?.(15000),
      });
      if (!response.ok) throw Error("Content unavailable");
      let rows = await response.json();
      if (!Array.isArray(rows)) return false;
      if (!id) {
        challengeKey = response.headers.get("X-Enquiry-Challenge");
        if (form.contains(document.activeElement)) challengeStart();
      }
      if (id) {
        const response = await post({ op: "preview", id });
        if (!response.ok) throw Error("Preview unavailable");
        const draft = await response.json();
        rows = overlay(rows, draft);
        if (
          draft.kind === "website/animation" &&
          !document.documentElement.classList.contains("still")
        )
          requestAnimationFrame(() =>
            selectScene(Number(draft.data.chapter) - 1),
          );
        if (draft.kind === "website" && draft.data.section === "Footer")
          requestAnimationFrame(() =>
            document.querySelector("footer").scrollIntoView(),
          );
        document.querySelector(".draft-banner").textContent =
          "Saved preview · " +
          (draft.data.name ||
            draft.data.section ||
            "Chapter " + draft.data.chapter);
      }
      renderPublished(rows, render, bindFilters, fields, grid);
      applyWebsite(rows);
      if (id) document.title = "Preview · " + document.title;
      if (!id && window.dhiraMetrics && Math.random() < 0.2)
        import("./metrics.js")
          .then(({ monitor }) => monitor(metric))
          .catch(() => {});
      return true;
    } catch {
      if (!id) metric("error", 1, "catalogue");
      if (id)
        document.querySelector(".draft-banner").textContent =
          "Preview unavailable · Showing the bundled website";
      return false;
    }
  }
  // Read the site-specific verification requirement before any POST. An
  // unavailable catalogue can be retried without rebinding the form.
  let ready;
  function ensureCatalogue() {
    return (ready ??= load().then((ok) => {
      if (!ok) ready = null;
      return ok;
    }));
  }
  ensureCatalogue();
  return async function send(data) {
    if (id != null || !(await ensureCatalogue())) return;
    if (challengeKey && !challenge) {
      challengeStart();
      return { error: "Complete verification, then select Send Enquiry." };
    }
    try {
      const r = await post({ op: "submit", data, challenge });
      const result = await r.json();
      if (!r.ok) {
        metric("submitFailed");
        return { error: result.error || "Unable to send. Please try again." };
      }
      if (typeof result.ref !== "string" || !result.ref.trim())
        throw Error("Missing enquiry reference");
      metric("submitSuccess");
      return { ref: result.ref };
    } catch (error) {
      metric("submitFailed", 1, "network");
      throw error;
    } finally {
      if (widget != null) {
        challenge = "";
        // A widget issue must not mask a confirmed delivery.
        try {
          window.turnstile.reset(widget);
        } catch {
          widget = undefined;
          challengeBox.replaceChildren();
        }
      }
    }
  };
}
