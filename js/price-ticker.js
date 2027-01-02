import { loadPrices, priceSnapshot } from './price-data.js'

const amount = new Intl.NumberFormat('en-IN', {style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2})
const money = paise => amount.format(paise / 100)
const date = time => new Date(time).toLocaleString('en-IN',{
  timeZone:'Asia/Kolkata', day:'numeric', month:'short', year:'numeric', hour:'numeric', minute:'2-digit'
}) + ' IST'

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text != null) node.textContent = text
  return node
}

function movement(change) {
  if (change == null) return element('span','No prior','price-missing')
  const [dir, symbol, description] = change > 0 ? ['up','▲ +','Up by '] :
    change < 0 ? ['down','▼ −','Down by '] : ['flat','— ','Unchanged, ']
  const delta = element('span',null,'price-delta price-'+dir)
  const icon = element('span',symbol)
  icon.setAttribute('aria-hidden','true')
  delta.append(icon,element('span',description,'price-reader'),money(Math.abs(change)))
  return delta
}

function renderRow(row, unit, list, body) {
  const item = element('li')
  const heading = element('th',row.name)
  heading.scope = 'row'
  item.append(element('span',row.name,'price-name'))
  const market = [row.market,row.contract].filter(Boolean).join(' · ')
  if (market) {
    heading.append(element('small',market))
    item.append(element('small',market))
  }
  if (row.manual) {
    item.append(element('span','Manual','price-manual'))
    heading.append(element('small','Manual override · '+date(row.updatedAt),'price-manual'))
  }
  const price = row.current == null ? 'Unavailable' : money(row.current)
  const current = element('td',price)
  const previous = element('td',row.previous == null ? '—' : money(row.previous))
  const change = element('td')
  if (row.current != null) {
    const value = element('b',price)
    value.append(element('small','/'+unit))
    item.append(value,movement(row.change))
    change.append(movement(row.change))
  } else {
    item.append(element('span',price,'price-missing'))
    change.textContent = '—'
  }
  const tr = element('tr')
  tr.append(heading,current,previous,change)
  body.append(tr)
  list.append(item)
}

export function initPriceTicker(root) {
  const find = selector => root.querySelector(selector)
  const motion = find('.price-motion'), expand = find('.price-expand')
  const belt = find('.price-belt'), board = find('#price-board')
  const heading = find('.price-key strong'), comparison = find('.price-key span')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = reduced.matches

  function setMotion() {
    root.classList.toggle('price-paused',paused)
    const action = paused ? 'Play price ticker' : 'Pause price ticker'
    motion.setAttribute('aria-label',action)
    motion.title = action
  }
  setMotion()
  reduced.addEventListener('change', () => {
    root.classList.remove('price-opt-in')
    if (reduced.matches) { paused = true; setMotion() }
  })
  motion.onclick = () => {
    paused = !paused
    if (!paused && reduced.matches) root.classList.add('price-opt-in')
    setMotion()
  }
  function showBoard(open) {
    board.hidden = !open
    expand.setAttribute('aria-expanded',String(open))
    if (open) board.scrollTop = 0
  }
  expand.onclick = () => showBoard(board.hidden)
  function dismissOutside(event) {
    if (!board.hidden && !root.contains(event.target)) showBoard(false)
  }
  document.addEventListener('pointerdown',dismissOutside)
  document.addEventListener('focusin',dismissOutside)
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !board.hidden) {
      showBoard(false)
      expand.focus()
    }
  })

  // Animate a single transform only while the strip is on screen. The
  // duplicate completes the loop but is excluded from the accessibility tree.
  if ('IntersectionObserver' in window) {
    root.classList.add('price-away')
    new IntersectionObserver(([entry]) => {
      root.classList.toggle('price-away',!entry.isIntersecting)
      if (!entry.isIntersecting) showBoard(false)
    }).observe(root)
  }
  function render(snapshot) {
    root.hidden = false
    if (!snapshot) {
      heading.textContent = 'Spice prices'
      comparison.textContent = 'INR'
      belt.replaceChildren(element('span','Prices unavailable','price-error'))
      find('.price-tools').hidden = true
      showBoard(false)
      find('tbody').replaceChildren()
      root.classList.add('price-offline')
      return
    }
    root.classList.remove('price-offline')
    find('.price-tools').hidden = false
    const {demo,source,basis,unit,asOf,rows} = snapshot
    const spot = basis === 'spot'
    const prior = spot ? 'close' : 'settlement'
    heading.textContent = (demo ? 'Sample ' + basis : spot ? 'Spot' : 'Futures') + ' prices'
    comparison.textContent = 'vs previous ' + prior
    find('.price-info strong').textContent = source+' · INR per '+unit
    find('.price-info p').textContent = (demo ? 'Illustrative prices only.' : 'Updated '+date(asOf)+'.') +
      ' Changes are measured against the previous trading session’s ' +
      (spot ? 'closing spot price.' : 'settlement for the same contract.')
    find('caption').textContent = heading.textContent+' in INR per '+unit
    find('thead th:nth-child(3)').textContent = 'Prior '+prior
    const list = element('ul'), body = find('tbody')
    list.setAttribute('aria-label',heading.textContent+' versus previous '+prior)
    body.replaceChildren()
    for (const row of rows) renderRow(row,unit,list,body)
    const repeat = list.cloneNode(true)
    repeat.setAttribute('aria-hidden','true')
    belt.style.setProperty('--price-count', String(rows.length))
    belt.replaceChildren(list,repeat)
  }

  const endpoint = root.dataset.priceUrl
  let data, lastView, loading = false, deadline
  function update() {
    clearTimeout(deadline)
    const snapshot = priceSnapshot(data)
    const view = JSON.stringify(snapshot)
    if (view !== lastView) { render(snapshot); lastView = view }
    if (snapshot && !snapshot.demo) {
      const expiry = Math.min(Date.parse(data.validUntil), ...data.quotes
        .map(q => Date.parse(q?.override?.expiresAt)).filter(time => time > Date.now()))
      deadline = setTimeout(update,Math.min(2147483647,Math.max(0,expiry-Date.now())))
    }
  }
  async function refresh() {
    if (loading) return
    loading = true
    try { data = await loadPrices(endpoint) }
    catch { data = null }
    finally { loading = false }
    update()
  }
  refresh()
  if (endpoint !== undefined) {
    setInterval(() => { if (!document.hidden) refresh() },60000)
    document.addEventListener('visibilitychange',() => {
      if (!document.hidden) { update(); refresh() }
    })
  }
}
