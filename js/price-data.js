import { products } from './content.js'

// Illustrative spot prices in integer paise per kg. No exchange data or simulated ticks.
const sample = {
  source: 'Dhira sample data', basis: 'spot', unit: 'kg',
  quotes: [
    {id:'chilli',    pricePaise:18600,  previousPaise:18200},
    {id:'turmeric',  pricePaise:14800,  previousPaise:15100},
    {id:'cumin',     pricePaise:26800,  previousPaise:26800},
    {id:'pepper',    pricePaise:65200,  previousPaise:64000},
    {id:'coriander', pricePaise:10400,  previousPaise:10600},
    {id:'cardamom',  pricePaise:247500, previousPaise:244000}
  ]
}

const validPrice = n => Number.isSafeInteger(n) && n > 0
const label = s => typeof s === 'string' && s.trim() && s.length <= 100
const timestamp = s => typeof s === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(s) ? Date.parse(s) : NaN

// A missing endpoint is the only way to enter demo mode. A failed or stale
// feed never falls back to sample values. The server owns prices and history.
export function priceSnapshot(data, now = Date.now()) {
  const demo = data === sample
  if (!data || !label(data.source) || !['spot','futures'].includes(data.basis) ||
      !['kg','quintal'].includes(data.unit) || !Array.isArray(data.quotes)) return null
  const asOf = timestamp(data.asOf)
  const validUntil = timestamp(data.validUntil)
  if (!demo && !(asOf <= now && now < validUntil)) return null

  // The sample covers six spices. Only extend coverage when the feed supplies a quote.
  const covered = new Set([...sample.quotes, ...data.quotes].map(q => q?.id))
  const rows = products.filter(p => covered.has(p.id)).map(({id,name}) => {
    const q = data.quotes.find(item => item?.id === id)
    if (!q || (!demo && !label(q.market)) ||
        (data.basis === 'futures' && !label(q.contract))) return {id,name}
    const override = q.override
    const manual = !demo && validPrice(override?.pricePaise) &&
      timestamp(override.updatedAt) <= now && now < timestamp(override.expiresAt)
    const current = manual ? override.pricePaise : q.pricePaise
    const previous = validPrice(q.previousPaise) ? q.previousPaise : null
    return {
      id, name, market: q.market, contract: data.basis === 'futures' ? q.contract : null,
      current: validPrice(current) ? current : null, previous,
      change: validPrice(current) && previous !== null ? current - previous : null,
      manual, updatedAt: manual ? timestamp(override.updatedAt) : asOf
    }
  })
  return {demo, source:data.source, basis:data.basis, unit:data.unit, asOf, rows}
}

// Opt in with data-price-url="/api/spice-prices" on .price-strip.
// Only the same-origin, read-only public projection belongs in the browser.
export async function loadPrices(endpoint) {
  if (endpoint === undefined) return sample
  if (!endpoint || new URL(endpoint, location.href).origin !== location.origin) return null
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(endpoint, {
      signal:controller.signal, mode:'same-origin', credentials:'omit', cache:'no-store'
    })
    return response.ok ? await response.json() : null
  } finally {
    clearTimeout(timeout)
  }
}
