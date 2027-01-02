# Dhira spice prices

## Current release

Open **Our Spices → All prices**. Six fictional spot prices use INR per kg. The signed change is the displayed price minus the sample close of the previous trading session. The figures are for layout review only. The sample has no update clock and makes no market data requests. The ticker does not set quotation prices.

Edit the integer paise amounts in `js/price-data.js` to change the sample. The product IDs and names come from `js/content.js`. The input format, validation and calculations are separate from `js/price-ticker.js`, which renders the strip and the table. Keep the offline file in sample mode.

## Connecting a licensed feed later

1. Contact [NCDEX data services](https://www.ncdex.com/tech/overview) or an authorized vendor. NCDEX describes spot and futures feeds, including delayed data, and requires a separate subscription agreement. Confirm public website display, geographic scope, delay, attribution, derived changes and historical storage in writing. Check [the tariff and permitted uses](https://ncdex.com/tech/tariffs) with the provider. Confirm coverage for each grade, product and location. A futures contract, a whole spice and a ground spice are different instruments.
2. Start with a licensed end-of-day spot series where available. A server job should use the provider's documented client and credentials from the server secret store. Validate the currency, grade, market, timestamp, unit and trading calendar. Keep credentials out of the page, client bundle and repository. Use a separate feed and clear contract labels if you choose futures.
3. Store each accepted observation in an append-only table keyed by provider, instrument, market, grade, unit, contract, trading session and provider revision. Persist the provider's session close or settlement with its date. Resolve the previous completed trading session from that history or a licensed official previous-close field. Skip holidays. Never compare against the last poll or a different expiry. If the baseline is missing, return null. Keep snapshots consistent in unit and basis. Do not reuse expired data.
4. Implement a same-origin, read-only `GET /api/spice-prices` that returns the public fields below. Use a provider timestamp for `asOf` and the licensed delay and market calendar to calculate `validUntil`. If quotes have different timestamps, publish only those valid for the snapshot. Withhold unsupported products. Use only catalogue IDs from `js/content.js` and return 503 if a valid snapshot is unavailable.
5. Once authorized and tested, set `data-price-url="/api/spice-prices"` on the `.price-strip` aside in the web build. The browser fetches the endpoint on load, when returning to the tab and every 60 seconds while visible. It times out after eight seconds. Stale or failed requests show **Prices unavailable**. No demo amounts are substituted in feed mode. The expanded view shows source, update time in IST and the comparison basis. No content from a vendor is inserted as HTML.

## Public response example

This fixture is fictional. Use ISO 8601 timestamps with a timezone. The example dates are illustrative and will expire. All money amounts are positive integer paise for the declared unit. The accepted units are `kg` and `quintal`. Fields are case sensitive.

```json
{
  "source": "Example provider",
  "basis": "spot",
  "unit": "kg",
  "asOf": "2026-12-15T16:00:00+05:30",
  "validUntil": "2026-12-16T16:00:00+05:30",
  "quotes": [
    {
      "id": "chilli",
      "market": "Example market, grade A",
      "pricePaise": 18600,
      "previousPaise": 18200,
      "override": {
        "pricePaise": 18500,
        "updatedAt": "2026-12-15T16:15:00+05:30",
        "expiresAt": "2026-12-15T20:00:00+05:30"
      }
    }
  ]
}
```

The six sample IDs are `chilli`, `turmeric`, `cumin`, `pepper`, `coriander` and `cardamom`. In feed mode these six appear as unavailable if their quotes are missing. Other catalogue items appear only when included in the feed. Use `basis: "futures"` only with a `contract` string identifying the specific expiry on each row. Use the previous settlement of the same contract. Use `pricePaise: null` for unavailable instruments. Omit `override` for a normal feed price. An override changes the displayed price and its difference from the prior official close. It never rewrites that close.

## Private admin integration for the backend phase

Add a **Spice prices** module to the separate business dashboard. Show the feed amount, source, contract or grade, unit, prior close, effective price and last update together. Keep feed ingestion running while an override is active.

- Reuse the dashboard's authenticated server sessions and require a dedicated price editor permission. Deny access by default and check every request, including reset. Require MFA for editors, validate the session and origin, and protect state changes with CSRF tokens. Follow the OWASP guides on [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- For **Set manual price**, send an authenticated `PUT /api/admin/spice-prices/{id}/override` with the amount, expiry, reason and expected version. Validate the instrument, amount, unit, allowed range and expiry on the server. Store the active override separately. In the same transaction append an audit event with actor, time, old and new amounts, reason and version. Reject stale writes. Mark the public row **Manual** and keep the reason and editor private.
- For **Return to feed**, use an authenticated `DELETE` on that override route. End the override and log the change. Expire it server-side even if no browser is open. Send the latest valid feed amount on the next read, or unavailable if stale. Invalidate cached public snapshots on changes. Only the display adapter exists in this release.
- Test reader denial, unauthenticated writes, invalid amounts, overlapping edits, expiry, missing previous sessions, outages and restoring the feed in staging before enabling public access.

## Local verification

Run `node build.mjs` for the offline version and `node build.mjs --web` for the web version. Then run `node tests/prices.mjs`, `node tests/back-to-top.mjs` and `node tests/smoke.mjs`. The price tests use local fixtures and no provider account.
