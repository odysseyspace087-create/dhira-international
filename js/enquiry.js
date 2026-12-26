import { products, markets, contact } from './content'
import { media } from './media'

export function makeEnquiry(go) {
  const form = document.querySelector('#enquiry')
  const fields = form.elements
  const preview = document.querySelector('dialog')
  const status = form.querySelector('.status')
  const copy = preview.querySelector('.copy')
  const submit = form.querySelector('button')
  const grid = document.querySelector('.products')
  const diagonal = '<svg class="i diagonal" aria-hidden="true"><use href="#arrow"/></svg>'

  for (const p of products) {
    const item = document.createElement('article')
    item.dataset.type = p.type
    const src=window.embeddedProducts?.[p.id] || media(p.id+'.webp')
    item.innerHTML = '<div class="photo"><img loading="lazy" decoding="async" src="'+src+'" alt="'+p.name+'" width="500" height="500"></div>'+
      '<h3>'+p.name+'</h3><p>'+p.description+'</p><button type="button" class="text-link" aria-label="Enquire about '+p.name+'">Enquire Now '+diagonal+'</button>'
    item.querySelector('button').onclick = () => {
      fields.product.value = p.name
      updateRequirements()
      fields.namedItem('name').focus({preventScroll:true})
      go('#quote')
    }
    grid.append(item)
    fields.product.add(new Option(p.name,p.name))
  }
  fields.product.add(new Option('Other — specify below','Other'))
  for (const button of document.querySelectorAll('[data-filter]')) {
    button.onclick = () => {
      const filter=button.dataset.filter
      document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed', b===button))
      for (const item of grid.children) item.hidden = filter!=='all' && item.dataset.type!==filter
    }
  }
  function syncDestination() {
    const selected = markets.findIndex(m=>m.name.toLowerCase()===fields.destination.value.toLowerCase().trim())
    document.querySelectorAll('.map-labels').forEach(map=>map.querySelectorAll('.market').forEach((el,i)=>el.classList.toggle('chosen',i===selected)))
    document.querySelectorAll('.static-map').forEach(map=>map.querySelectorAll('.route').forEach((el,i)=>el.setAttribute('stroke',i===selected?'#800823':'#ab7621')))
  }
  markets.forEach(m=>{
    document.querySelector('#ports').append(new Option(m.name,m.name))
  })
  // Map pins and the enquiry form share a single destination value.
  document.querySelectorAll('.map-labels').forEach(map=>{
    map.onclick=e=>{
      const label=e.target.closest('.market')
      if(!label)return
      const i=[...map.querySelectorAll('.market')].indexOf(label)
      fields.destination.value=label.classList.contains('chosen')?'':markets[i].name
      syncDestination()
    }
  })
  function updateRequirements() {
    const other=fields.product.value==='Other'
    fields.message.required=other
    form.querySelector('small').textContent=other?'(please name the spice)':'(optional)'
  }
  fields.product.onchange=updateRequirements
  fields.destination.oninput=syncDestination
  syncDestination()
  for (const [value,protocol] of [[contact.email,'mailto:'],[contact.phone,'tel:']]){
    if(!value) continue
    const link = document.createElement('a')
    link.className='text-link'
    link.href=protocol+value
    link.textContent=value
    document.querySelector('.company-contacts').append(link)
  }
  if(contact.endpoint){
    submit.querySelector('span').textContent='Send Enquiry'
    status.textContent=''
  }
  form.oninput = e=>{
    const f = e.target
    if(f.required && f.type==='text') f.setCustomValidity(f.value.trim()?'':'Please enter a value.')
    if(f===fields.product||f===fields.message) updateRequirements()
  }
  form.onsubmit = async e=>{
    e.preventDefault()
    const data = Object.fromEntries(new FormData(form))
    if (!contact.endpoint) {
      preview.querySelector('pre').textContent = [
        'Dear Dhira International,','','Please quote for the following enquiry.',
        'Spice: '+data.product, 'Quantity: '+data.quantity+' '+data.unit, 'Destination: '+data.destination,
        data.message.trim(), '',data.name, data.company, data.email
      ].join('\n')
      preview.querySelector('.copied').textContent=''
      preview.showModal()
      return
    }
    submit.disabled=true
    status.textContent='Sending…'
    try {
      const result = await fetch(contact.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)})
      if (!result.ok) throw Error('Could not send')
      status.textContent='Thank you. Your enquiry has been sent.'
      form.reset()
      updateRequirements()
      syncDestination()
    } catch { status.textContent='Unable to confirm delivery. Your details are still here. Please try again.' }
    finally { submit.disabled=false }
  }
  copy.onclick=async()=>{
    const content=preview.querySelector('pre')
    try{
      await navigator.clipboard.writeText(content.textContent)
      preview.querySelector('.copied').textContent='Enquiry copied to clipboard.'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(content)
      window.getSelection().removeAllRanges()
      window.getSelection().addRange(range)
      preview.querySelector('.copied').textContent='Text selected. Use Copy on your device.'
    }
  }
  preview.querySelectorAll('.edit,.close').forEach(b=>b.onclick=()=>preview.close())
  return syncDestination
}
