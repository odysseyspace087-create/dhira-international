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
    {id:'cardamom',        pricePaise:247500,   previousPaise:244000},
    {id:'black-cardamom',  pricePaise:168000,   previousPaise:170000},
    {id:'cloves',          pricePaise:92500,    previousPaise:91500},
    {id:'cinnamon',        pricePaise:38500,    previousPaise:38500},
    {id:'fennel',          pricePaise:16200,    previousPaise:15800},
    {id:'fenugreek',       pricePaise:7800,     previousPaise:8000},
    {id:'mustard',         pricePaise:6400,     previousPaise:6300},
    {id:'carom',           pricePaise:21500,    previousPaise:21800},
    {id:'nigella',         pricePaise:24200,    previousPaise:24200},
    {id:'bay-leaves',      pricePaise:13500,    previousPaise:13200},
    {id:'dry-ginger',      pricePaise:32500,    previousPaise:33000},
    {id:'garlic',          pricePaise:11200,    previousPaise:10900},
    {id:'asafoetida',      pricePaise:185000,   previousPaise:182500},
    {id:'nutmeg',          pricePaise:74000,    previousPaise:75000},
    {id:'mace',            pricePaise:198000,   previousPaise:198000},
    {id:'star-anise',      pricePaise:87000,    previousPaise:85500},
    {id:'poppy',           pricePaise:142000,   previousPaise:145000},
    {id:'sesame',          pricePaise:15600,    previousPaise:15400},
    {id:'dill',            pricePaise:12800,    previousPaise:12800},
    {id:'shahi-jeera',     pricePaise:118000,   previousPaise:116500},
    {id:'saffron',         pricePaise:23500000, previousPaise:23400000},
    {id:'long-pepper',     pricePaise:95000,    previousPaise:96500},
    {id:'dry-mango',       pricePaise:22500,    previousPaise:22200},
    {id:'tamarind',        pricePaise:12600,    previousPaise:12900},
    {id:'kokum',           pricePaise:28000,    previousPaise:28000},
    {id:'anardana',        pricePaise:48500,    previousPaise:48000},
    {id:'curry-leaves',    pricePaise:8600,     previousPaise:9000},
    {id:'kasuri-methi',    pricePaise:24500,    previousPaise:24000},
    {id:'mint',            pricePaise:9200,     previousPaise:9200},
    {id:'coriander-leaves',pricePaise:5800,     previousPaise:6200},
    {id:'indian-bay-leaf', pricePaise:16500,    previousPaise:16200},
    {id:'radhuni',         pricePaise:42000,    previousPaise:42800},
    {id:'ajmod',           pricePaise:18400,    previousPaise:18400},
    {id:'basil',           pricePaise:36000,    previousPaise:35500},
    {id:'garden-cress',    pricePaise:17200,    previousPaise:17500}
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

  // Keep the catalogue order even if a feed omits a price or changes its order.
  const quotes = new Map(data.quotes.map(q => [q?.id, q]))
  const rows = products.map(({id,name}) => {
    const q = quotes.get(id)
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
