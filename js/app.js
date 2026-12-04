/* Sydney on the Farm Direct: customer ordering PWA. Vanilla ES modules, hash routing, no build step. */
import { CONFIG } from './config.js';
import { createOrder, getStatus, getMenu, isDemo, isOrderingClosed, isEndpointMissing } from './api.js';
import * as store from './store.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const main = $('#main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* escape, then highlight any [placeholder] text in yellow so it's obvious it still needs real info */
const ph = s => esc(s).replace(/\[([^\]]+)\]/g, '<span class="ph">[$1]</span>');
const money = p => (p == null || isNaN(p)) ? `<span class="price-soon">${esc(CONFIG.PRICE_PLACEHOLDER)}</span>` : '$' + Number(p).toFixed(2);

const roundQty = n => Math.round(Number(n) * 10000) / 10000;
const minQty = p => (p?.min_qty > 0 ? p.min_qty : (p?.qty_step > 0 ? p.qty_step : 1));
const qtyStep = p => (p?.qty_step > 0 ? p.qty_step : null);
const usesQtyStep = p => !!qtyStep(p);
const lineDozens = (p, opt, qty) => {
  const per = opt?.dozens_per_unit || p?.dozens_per_unit;
  return (per > 0) ? roundQty(qty * per) : 0;
};
const qtyLabel = (q, p) => {
  if (p?.dozens_per_unit === 1) {
    const cookies = roundQty(q * 12);
    if (q === 0.5) return '½ dozen (6 cookies)';
    if (q === 1) return '1 dozen (12 cookies)';
    return `${q} dozen (${cookies} cookies)`;
  }
  return String(q);
};
const snapQtyDown = (raw, p) => {
  const step = qtyStep(p), min = minQty(p);
  if (!(raw > 0)) return 0;
  if (!step) { const n = Math.floor(raw); return n >= min ? Math.min(99, n) : 0; }
  if (raw + 1e-9 < min) return 0;
  return Math.min(99, roundQty(min + Math.floor((raw - min + 1e-9) / step) * step));
};
const maxQtyForRemaining = (p, opt, remaining) => {
  const per = opt?.dozens_per_unit || p?.dozens_per_unit;
  if (!(per > 0) || remaining == null) return 99;
  if (!(remaining > 0)) return 0;
  return snapQtyDown(remaining / per, p);
};
const remainingAfterCart = (exceptIndex = -1) => {
  const o = DATA?.ordering;
  if (!o || o.unlimited || o.remaining_dozens == null) return null;
  let used = 0;
  store.getCart().forEach((l, i) => { if (i === exceptIndex) return; const p = BY[l.product_id]; if (p) used += lineDozens(p, (p.options || []).find(x => x.id === l.option_id), l.quantity); });
  return roundQty(o.remaining_dozens - used);
};
const contactLinks = () => {
  const email = `<a href="mailto:${esc(CONFIG.CONTACT_EMAIL)}">${esc(CONFIG.CONTACT_EMAIL)}</a>`;
  const ig = `<a href="${esc(CONFIG.INSTAGRAM_URL)}" rel="noopener">Instagram</a>`;
  const fb = `<a href="${esc(CONFIG.FACEBOOK_URL)}" rel="noopener">Facebook</a>`;
  return { email, ig, fb, line: `email ${email} or message us on ${ig} or ${fb}` };
};
const comingSoonNotice = () => {
  if (!isEndpointMissing()) return '';
  return `<section class="notice" role="status"><b>Online ordering coming soon.</b> You can browse the menu now. To request cookies in the meantime, ${contactLinks().line}.</section>`;
};
const weekBanner = () => {
  if (isEndpointMissing()) return comingSoonNotice();
  const o = DATA?.ordering; if (!o) return '';
  const cls = (o.paused || !o.in_window || o.sold_out) ? 'notice' : 'notice olive';
  return `<section class="${cls}" role="status"><b>${esc(o.message_short)}</b> ${esc(o.message)}</section>`;
};


let DATA = { categories: [], products: [] }, BY = {};
const AVAIL = { 'available': ['Available', 'now'], 'seasonal': ['Seasonal', 'seasonal'], 'coming-soon': ['Coming soon', 'soon'] };
/* Orderable = Available, or Seasonal and switched on ("in_season" from the Sheet; a menu without the flag counts as on). */
const orderable = p => p.availability === 'available' || (p.availability === 'seasonal' && p.in_season !== false);
const unitPrice = (p, optId) => { const o = (p.options || []).find(o => o.id === optId); return o && o.price != null ? o.price : (p.price ?? null); };
const optLabel = (p, optId) => (p.options || []).find(o => o.id === optId)?.label ?? null;
const BADGE = 'img/badge-clean.svg';

function photo(p, cls = 'photo', big = false) {
  if (p.photo_url) { /* picture from Sydney's Google Drive photo folder (via the Sheet) */
    const src = big ? p.photo_url : (p.photo_thumb_url || p.photo_url), alt = big ? p.photo_url_alt : (p.photo_thumb_url_alt || p.photo_url_alt);
    return `<img class="${cls}" src="${esc(src)}" ${alt ? `data-alt-src="${esc(alt)}" ` : ''}data-name="${esc(p.name)}" alt="${esc(p.photo_alt || p.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="800" height="800">`;
  }
  if (p.photo) return `<img class="${cls}" src="img/${esc(p.photo)}${big ? '' : '-sm'}.webp" alt="${esc(p.photo_alt || p.name)}" loading="lazy" decoding="async" width="800" height="800">`;
  return `<div class="nophoto" role="img" aria-label="${esc(p.name)} (photo coming soon)"><img src="${BADGE}" alt="" width="80" height="80"><span>photo coming soon</span></div>`;
}
/* A Drive picture that fails to load: try the second address once, then show the badge placeholder. */
addEventListener('error', e => {
  const im = e.target; if (!(im instanceof HTMLImageElement) || !im.dataset.name) return;
  if (im.dataset.altSrc) { const s = im.dataset.altSrc; delete im.dataset.altSrc; im.src = s; return; }
  const d = document.createElement('div'); d.className = 'nophoto'; d.setAttribute('role', 'img'); d.setAttribute('aria-label', im.dataset.name + ' (photo coming soon)');
  d.innerHTML = `<img src="${BADGE}" alt="" width="80" height="80"><span>photo coming soon</span>`; im.replaceWith(d);
}, true);
const tag = p => { const [t, c] = AVAIL[p.availability] || AVAIL.available; return `<span class="tag ${c}">${p.availability === 'seasonal' && !orderable(p) ? 'Seasonal · not on right now' : t}</span>`; };
function priceOf(p) {
  if (p.availability === 'coming-soon') return '<span class="muted">Coming soon</span>';
  if (!orderable(p)) return '<span class="muted">Not on right now</span>';
  if (p.options?.length) { const ps = p.options.map(o => o.price).filter(x => x != null); return ps.length ? 'from ' + money(Math.min(...ps)) : money(null); }
  return money(p.price);
}
const card = (p, h = 'h3') => `<a class="pcard${orderable(p) ? '' : ' soon'}" href="#/product/${encodeURIComponent(p.slug)}">
  <div class="ph-img">${photo(p)}</div>
  <div class="body">${tag(p)}<${h} class="pc-title">${esc(p.name)}</${h}><div class="price">${priceOf(p)}</div></div></a>`;

/* ---------- dates & ids ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pickupDayName = () => (DATA && DATA.ordering && DATA.ordering.pickup_day) || CONFIG.PICKUP_DAY || '';
const pickupSpots = () => (DATA && DATA.ordering && DATA.ordering.pickup_locations && DATA.ordering.pickup_locations.length) ? DATA.ordering.pickup_locations : (CONFIG.PICKUP_LOCATIONS || []);
const minNeededBy = () => {
  const d = new Date(); d.setDate(d.getDate() + (Number(CONFIG.MIN_LEAD_DAYS) || 0));
  let iso = ymd(d);
  const day = pickupDayName();
  if (day) {
    const names = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const want = names.indexOf(day);
    if (want >= 0) {
      const [y, m, da] = iso.split('-').map(Number), dt = new Date(y, m - 1, da);
      dt.setDate(dt.getDate() + ((want - dt.getDay() + 7) % 7));
      iso = ymd(dt);
    }
  }
  return iso;
};
const niceDate = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); };
function newOrderId() {
  const d = new Date(), A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = new Uint32Array(4); crypto.getRandomValues(r);
  return `SOF-${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${[...r].map(x => A[x % A.length]).join('')}`;
}

/* ---------- toast, title, tabs ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function updateCount() { const n = store.cartCount(); $$('[data-count]').forEach(el => { el.hidden = !n; el.textContent = n; }); $$('[data-tab=cart]').forEach(a => a.setAttribute('aria-label', n ? `Cart, ${n} item${n > 1 ? 's' : ''}` : 'Cart')); }
store.onCartChange(updateCount);

/* ---------- screens ---------- */
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const SHARE_ICO = '<svg class="share-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>';
const iosSteps = `<ol class="steps"><li>Open this page in <b>Safari</b> (not inside Instagram or Facebook).</li><li>Tap the <b>•••</b> button next to the address bar, then <b>Share</b> ${SHARE_ICO}. On older iPhones, tap the Share button ${SHARE_ICO} directly.</li><li>Scroll down and tap <b>Add to Home Screen</b> (if it's missing, tap <b>Edit Actions</b> to add it).</li><li>Leave <b>Open as Web App</b> on, then tap <b>Add</b>.</li></ol>`;

function homeView() {
  const feat = DATA.products.filter(p => p.availability === 'available').slice(0, 4);
  let week = CONFIG.THIS_WEEK_SLUGS.map(s => BY[s]).filter(Boolean);
  if (!week.length) week = DATA.products.filter(p => p.featured && orderable(p));      /* ticked "Baking this week?" in the Sheet */
  const fallback = !week.length; if (fallback) week = DATA.products.filter(orderable);
  const showIOS = isIOS() && !isStandalone() && !store.getPref('iosHintDismissed', false);
  return `
  <section class="hero">
    <img class="hero-badge" src="img/badge-hero.webp" alt="Sydney on the Farm badge: a red barn with wheat, Parkland County, Alberta" width="300" height="300" fetchpriority="high">
    <div>
      <p class="script">Fresh from the farm kitchen</p>
      <h1>Home baking, made with love near Devon, Alberta</h1>
      <p class="lede">Small-batch cookies from Sydney's farm kitchen near Devon, Alberta. Browse the menu now — online ordering is coming soon.</p>
      <div class="hero-ctas"><a class="btn" href="#/menu">Browse the menu</a><a class="btn btn-ghost" href="#/orders">My orders</a></div>
    </div>
  </section>
  ${showIOS ? `<section class="notice install-hint" aria-label="Install on iPhone"><div><b>Add Farm Direct to your iPhone</b>${iosSteps}</div><button class="x" type="button" data-dismiss-ios aria-label="Dismiss install tip">×</button></section>` : ''}
  ${weekBanner()}
  <div class="home-cols">
    <section class="section"><div class="section-head"><h2>Favourites</h2><a href="#/menu">See all</a></div>
      <div class="scroller">${feat.map(p => card(p)).join('')}</div></section>
    <section class="section card"><h2>What's baking this week</h2>
      ${DATA.this_week_note ? `<p class="small">${esc(DATA.this_week_note)}</p>` : ''}
      ${fallback ? `<p class="small">${CONFIG.THIS_WEEK_NOTE ? esc(CONFIG.THIS_WEEK_NOTE) + ' ' : ''}On the menu now:</p>` : ''}
      <ul class="week">${week.map(p => `<li><span class="dot" aria-hidden="true"></span><a href="#/product/${encodeURIComponent(p.slug)}">${esc(p.name)}</a></li>`).join('')}</ul>
      <p class="small muted" style="margin:.6rem 0 0">Orders open Friday and close at the end of the day Tuesday. Pickup is on ${esc(pickupDayName() || 'Thursday')}s and is free.</p></section>
  </div>
  <section class="section notice olive"><b>Coming later:</b> cake pops, hockey pops, custom &amp; themed orders (about 2 weeks' notice for large orders), canning &amp; preserves, farm fresh eggs and handmade crafts.</section>
  ${footer()}`;
}
const footer = () => `<footer class="foot"><p>Sydney on the Farm <span class="direct-tag">Direct</span> · Parkland County, near Devon, AB</p>
  <p>Prepared in a home kitchen that is not subject to inspection. Not for resale. <a href="${esc(CONFIG.DISCLAIMER_URL)}">Disclaimer</a></p></footer>`;

let filter = 'all';
function menuView() {
  const cats = DATA.categories.map(c => { const ps = DATA.products.filter(p => p.category === c.id); return { ...c, n: ps.length, soon: ps.length && ps.every(p => !orderable(p)) }; }).filter(c => c.n);
  const list = DATA.products.filter(p => filter === 'all' || p.category === filter)
    .sort((a, b) => (orderable(b) - orderable(a)));
  return `<h1>Menu</h1>
  ${weekBanner()}
  <div class="chips" role="group" aria-label="Filter by category">
    <button class="chip" type="button" data-filter="all" aria-pressed="${filter === 'all'}">All</button>
    ${cats.map(c => `<button class="chip" type="button" data-filter="${esc(c.id)}" aria-pressed="${filter === c.id}">${esc(c.label)}${c.soon ? ' <small>· soon</small>' : ''}</button>`).join('')}
  </div>
  <p class="small muted" id="menu-count" aria-live="polite">${list.length} item${list.length === 1 ? '' : 's'}</p>
  <div class="grid">${list.map(p => card(p, 'h2')).join('')}</div>${footer()}`;
}


function qtyField(p, value, name = 'qty') {
  const left = remainingAfterCart(), max = maxQtyForRemaining(p, null, left), min = minQty(p);
  if (usesQtyStep(p)) {
    const choices = [];
    for (let q = min; q <= max + 1e-9; q = roundQty(q + qtyStep(p))) choices.push(q);
    const sel = value != null ? value : min;
    const opts = [`<option value="0">None</option>`].concat(choices.map(q => `<option value="${q}" ${q === sel ? 'selected' : ''}>${esc(qtyLabel(q, p))}</option>`)).join('');
    const empty = !choices.length ? `<p class="small muted">Not enough of this week\u2019s quota left for this item.</p>` : '';
    return `<fieldset><legend id="qty-l">${p.dozens_per_unit === 1 ? 'Amount' : 'Quantity'}</legend>
      <select id="qty" name="${name}" aria-labelledby="qty-l">${opts}</select>${empty}
    </fieldset>`;
  }
  const v = value != null ? value : min;
  const step = qtyStep(p) || 1;
  return `<fieldset><legend id="qty-l">Quantity</legend>
    <div class="stepper"><button type="button" data-step="-${step}" aria-label="Decrease quantity">−</button><input id="qty" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${v}" aria-labelledby="qty-l"><button type="button" data-step="${step}" aria-label="Increase quantity">+</button></div>
  </fieldset>`;
}
function cartQty(p, l, i) {
  const left = remainingAfterCart(i), max = maxQtyForRemaining(p, (p.options || []).find(o => o.id === l.option_id), left);
  if (usesQtyStep(p)) {
    const min = minQty(p), choices = [];
    for (let q = min; q <= max + 1e-9; q = roundQty(q + qtyStep(p))) choices.push(q);
    if (l.quantity && !choices.includes(roundQty(l.quantity)) && choices.length) choices.push(roundQty(l.quantity));
    return `<select data-qty="${i}" aria-label="Amount of ${esc(p.name)}">${choices.map(q => `<option value="${q}" ${roundQty(l.quantity) === q ? 'selected' : ''}>${esc(qtyLabel(q, p))}</option>`).join('')}</select>`;
  }
  const step = qtyStep(p) || 1;
  return `<div class="stepper"><button type="button" data-line="${i}" data-d="-${step}" aria-label="One less ${esc(p.name)}">−</button><input type="number" min="0" max="${max}" step="${step}" value="${l.quantity}" data-qty="${i}" aria-label="Quantity of ${esc(p.name)}"><button type="button" data-line="${i}" data-d="${step}" aria-label="One more ${esc(p.name)}">+</button></div>`;
}

function productView(slug) {
  const p = BY[slug]; if (!p) return notFound();
  const can = orderable(p), opts = p.options || [];
  return `<a class="back" href="#/menu">‹ Menu</a>
  <article class="detail">
    <div class="media">${photo(p, 'photo', true)}</div>
    <div>
      ${tag(p)}
      <h1 style="margin-top:.4rem">${esc(p.name)}</h1>
      <p>${ph(p.description)}</p>
      <ul class="meta">
        ${usesQtyStep(p) && p.dozens_per_unit === 1 ? '<li><b>Sold in:</b> half-dozen amounts (6, 12, 18 cookies …)</li>' : (p.unit ? `<li><b>Size:</b> ${ph(p.unit)}</li>` : '')}
        ${p.availability === 'coming-soon' ? '' : `<li><b>Contains:</b> ${p.allergens ? ph(p.allergens) : 'Made in a kitchen that handles wheat, milk, eggs, nuts and soy. Ingredient list on request.'}</li>`}
        ${p.note ? `<li>${ph(p.note)}</li>` : ''}
      </ul>
      ${can && !isEndpointMissing() ? `<form id="add-form" novalidate>
        ${!usesQtyStep(p) && opts.length ? `<fieldset><legend>Size</legend><div class="opts">${opts.map((o, i) => `<label class="opt"><input type="radio" name="opt" value="${esc(o.id)}" ${i ? '' : 'checked'}><span>${esc(o.label)} · ${money(o.price ?? p.price)}</span></label>`).join('')}</div></fieldset>`
          : `<p><b>Price:</b> ${money(p.price)}</p>`}
        ${qtyField(p)}
        <button class="btn btn-block" type="submit"${maxQtyForRemaining(p, null, remainingAfterCart()) < minQty(p) ? ' disabled' : ''}>Add to cart</button>
        <a class="btn btn-ghost btn-block" href="#/cart" style="margin-top:.5rem">View cart</a>
        <p class="small muted" style="margin-top:.6rem">Prices are confirmed by Sydney when she accepts your order.</p>
      </form>` : (isEndpointMissing() ? comingSoonNotice() : `<p class="notice">${p.availability === 'seasonal' ? 'This seasonal treat is not on right now. Check back soon!' : 'This one is coming soon. Check back later!'}</p>`)}
    </div>
  </article>`;
}

function cartView() {
  const cart = store.getCart().filter(l => BY[l.product_id]);
  if (!cart.length) return `<h1>Cart</h1><div class="empty card"><img src="${BADGE}" alt="" width="120" height="120"><h2>Your cart is empty</h2><p>Have a look at what Sydney is baking.</p><a class="btn" href="#/menu">Browse the menu</a></div>`;
  const anyTBD = cart.some(l => unitPrice(BY[l.product_id], l.option_id) == null);
  const total = cart.reduce((t, l) => t + (unitPrice(BY[l.product_id], l.option_id) || 0) * l.quantity, 0);
  const closed = isOrderingClosed(DATA && DATA.ordering);
  return `<div class="narrow"><h1>Cart</h1>
  ${weekBanner()}
  <ul class="lines">${cart.map((l, i) => { const p = BY[l.product_id], u = unitPrice(p, l.option_id), o = optLabel(p, l.option_id); return `<li class="line">
    <div class="thumb">${photo(p)}</div>
    <div><div class="nm">${esc(p.name)}</div><div class="sub">${o ? esc(o) + ' · ' : ''}${money(u)} each</div><button class="linkbtn" type="button" data-remove="${i}">Remove<span class="hp"> ${esc(p.name)}</span></button></div>
    ${cartQty(p, l, i)}
  </li>`; }).join('')}</ul>
  <div class="totals"><span>Estimated total</span><span>${anyTBD ? money(null) : money(total)}</span></div>
  <p class="small muted">Sydney confirms the final total when she accepts your order. Nothing is charged in the app: she'll send payment details (Square) once your order is confirmed.</p>
  ${isEndpointMissing() ? comingSoonNotice() : (closed ? `<p class="notice" role="status">${DATA.ordering ? `<b>${esc(DATA.ordering.message_short)}</b> ${esc(DATA.ordering.message)}` : 'Ordering is closed just now.'}</p>` : `<a class="btn btn-block" href="#/checkout">Request this order</a>`)}
  <p style="text-align:center;margin-top:.8rem"><a href="#/menu">Keep browsing</a></p></div>`;
}

function checkoutView() {
  const cart = store.getCart().filter(l => BY[l.product_id]);
  if (isEndpointMissing()) {
    return `<a class="back" href="#/menu">‹ Menu</a><h1>Request your order</h1>
    ${comingSoonNotice()}
    <p style="text-align:center;margin-top:.8rem"><a href="#/menu">Back to the menu</a></p>`;
  }
  if (!cart.length) return cartView();
  if (isOrderingClosed(DATA && DATA.ordering)) {
    const o = DATA && DATA.ordering;
    const notice = isEndpointMissing() ? comingSoonNotice() : `<div class="notice" role="status"><strong>${esc(o && o.message_short ? o.message_short : 'Ordering is closed just now.')}</strong> ${esc(o && o.message ? o.message : '')}</div>`;
    return `<a class="back" href="#/cart">‹ Cart</a><h1>Request your order</h1>
    ${notice}
    <aside class="card summary" aria-label="Order summary"><h2>Your order</h2><ul class="lines">${cart.map(l => { const p = BY[l.product_id], o = optLabel(p, l.option_id); return `<li><span>${l.quantity} × ${esc(p.name)}${o ? ' (' + esc(o) + ')' : ''}</span><span>${money(unitPrice(p, l.option_id))}</span></li>`; }).join('')}</ul><a class="small" href="#/cart">Edit cart</a></aside>
    <p style="text-align:center;margin-top:.8rem"><a href="#/menu">Back to the menu</a></p>`;
  }
  const me = store.getPref('customer', {}), min = minNeededBy();
  const pickupDay = pickupDayName();
  return `<a class="back" href="#/cart">‹ Cart</a><h1>Request your order</h1>
  ${weekBanner()}
  ${isDemo() ? `<p class="notice ink"><b>Demo mode:</b> your order will only be saved on this device. Nothing is sent to Sydney yet.</p>` : ''}
  <div class="checkout-cols">
  <form id="checkout" class="form card" novalidate>
    <div class="field"><label class="lbl" for="name">Your name <span class="req" aria-hidden="true">*</span></label>
      <input id="name" name="name" type="text" autocomplete="name" required value="${esc(me.name)}" aria-describedby="name-err"><div class="err" id="name-err"></div></div>
    <div class="field"><label class="lbl" for="email">Email <span class="req" aria-hidden="true">*</span></label>
      <input id="email" name="email" type="email" autocomplete="email" inputmode="email" required value="${esc(me.email)}" aria-describedby="email-hint email-err"><div class="hint" id="email-hint">We'll email you when Sydney accepts your order, and again when it's ready.</div><div class="err" id="email-err"></div></div>
    <div class="field"><label class="lbl" for="phone">Phone <span class="muted small">(optional)</span></label>
      <input id="phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" value="${esc(me.phone)}"></div>
    <div class="field"><label class="lbl" for="needed">Pickup / delivery date <span class="req" aria-hidden="true">*</span></label>
      <input id="needed" name="needed" type="date" required min="${min}" ${pickupDay ? `step="7" value="${min}"` : ''} aria-describedby="needed-hint needed-err"><div class="hint" id="needed-hint">${pickupDay ? `Pickup and delivery are on ${esc(pickupDay)}s. ` : ''}Earliest: ${niceDate(min)}.</div><div class="err" id="needed-err"></div></div>
    <fieldset class="field"><legend>Pickup or delivery?</legend>
      <div class="radios opts">${[['pickup', 'Pickup (free)'], ['delivery', 'Delivery']].map(([v, t], i) => `<label class="opt"><input type="radio" name="method" value="${v}" ${i ? '' : 'checked'}><span>${t}</span></label>`).join('')}</div></fieldset>
    <fieldset class="field" id="location-field"><legend>Pickup spot</legend>
      <div class="radios opts">${pickupSpots().map(l => `<label class="opt"><input type="radio" name="location" value="${esc(l.id)}"><span>${esc(l.label)}<br><small class="muted">${esc(pickupDay ? pickupDay + 's, ' : '')}${esc(l.times || '')}</small></span></label>`).join('')}</div>
      <div class="err" id="location-err" role="alert"></div></fieldset>
    <div class="field" id="delivery-note" hidden><div class="hint"><b>Delivery is for regular customers only</b>, within Devon and Spruce Grove, on the route between the two towns, or in the Graminia area. Graminia is free. Devon or Spruce Grove is $10, free on orders over $50. Delivery pricing otherwise depends on distance. Please put your town or area in the order notes, and Sydney will confirm delivery with you.</div></div>
    <div class="field"><label class="lbl" for="allergy">Allergies <span class="muted small">(optional)</span></label>
      <textarea id="allergy" name="allergy" maxlength="500" aria-describedby="allergy-hint"></textarea><div class="hint" id="allergy-hint">Tell us about any allergies. Sydney's kitchen handles wheat, milk, eggs, nuts and soy and can't guarantee items are allergen-free.</div></div>
    <div class="field"><label class="lbl" for="notes">Order notes <span class="muted small">(optional)</span></label>
      <textarea id="notes" name="notes" maxlength="1000" placeholder="Delivery town or area, questions, anything else"></textarea></div>
    <div class="hp" aria-hidden="true"><label for="website">Leave this empty</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
    <div class="legal"><p>Prepared in a home kitchen that is not subject to inspection.</p><p class="nfr">Not for resale.</p></div>
    <div class="field"><label class="check"><input id="ack" type="checkbox" required aria-describedby="ack-err"><span>I understand this food is home-prepared in a kitchen that is not inspected, and it is not for resale. <a href="${esc(CONFIG.DISCLAIMER_URL)}" target="_blank" rel="noopener">Read the disclaimer</a></span></label><div class="err" id="ack-err"></div></div>
    <button class="btn btn-block" id="send" type="submit">${isDemo() ? 'Send order request (demo)' : 'Send order request'}</button>
    <div class="err" id="send-err" role="alert"></div>
    <p class="small muted" style="margin-top:.6rem">No payment is taken in the app. When Sydney confirms your order, she'll send payment details (Square).</p>
  </form>
  <aside class="card summary" aria-label="Order summary"><h2>Your order</h2><ul class="lines">${cart.map(l => { const p = BY[l.product_id], o = optLabel(p, l.option_id); return `<li><span>${l.quantity} × ${esc(p.name)}${o ? ' (' + esc(o) + ')' : ''}</span><span>${money(unitPrice(p, l.option_id))}</span></li>`; }).join('')}</ul><a class="small" href="#/cart">Edit cart</a></aside>
  </div>`;
}

const METHOD = { pickup: 'Pickup', delivery: 'Delivery', either: 'Pickup or delivery' };
const methodLine = p => { const m = METHOD[p.pickup.method] || p.pickup.method, l = p.pickup.location && pickupSpots().find(x => x.id === p.pickup.location); return l ? `${m}: ${l.label}` : m; };
const STEPS = `<ol class="timeline">
  <li><b>Sydney reviews your request</b>She checks she can bake it for your date.</li>
  <li><b>You get an email when it's accepted</b>Your order is then in progress, and the email has payment details (Square). If she can't fit it in, she'll let you know.</li>
  <li><b>Another email when it's complete</b>Your order is baked and packaged. Pick it up on Thursday at the spot you chose, or Sydney will be in touch about delivery.</li></ol>`;
function doneView(id) {
  const o = store.getOrders().find(o => o.order_id === id);
  if (!o) return notFound();
  return `<div class="narrow done card">
    <img src="img/badge-hero.webp" alt="" width="120" height="120" style="width:120px;margin:0 auto .4rem">
    <p class="script">Thank you!</p><h1>Order request ${o.demo ? 'saved' : 'sent'}</h1>
    ${o.demo ? `<p class="notice ink small">Demo mode: this order is only saved on this device. Sydney hasn't received it.</p>` : ''}
    <p>Your order number</p><div class="ord">${esc(o.order_id)}</div>
    <p class="small">For <b>${esc(niceDate(o.payload.pickup.requested_date))}</b> · ${esc(methodLine(o.payload))}</p>
    <h2 style="margin-top:1rem">What happens next</h2>${STEPS}
    <a class="btn btn-block" href="#/orders">View my orders</a>
    <p style="margin-top:.8rem"><a href="#/menu">Back to the menu</a></p></div>`;
}

const ST_CLASS = { 'Pending review': 'st-pending', 'Accepted / in progress': 'st-accepted', 'Declined': 'st-declined', 'Complete': 'st-complete' };
const ST_DESC = { 'Pending review': 'Sydney has your request and will review it soon.', 'Accepted / in progress': 'Sydney can bake it. You got an email.', 'Declined': "Sydney can't fill it this time.", 'Complete': 'Baked and packaged. Pick it up on Thursday, or Sydney will be in touch about delivery.' };
function ordersView() {
  const all = store.getOrders();
  return `<div class="narrow"><h1>My orders</h1>
  <p class="small muted">Orders sent from this phone or computer are saved here.</p>
  ${!all.length ? `<div class="empty card"><img src="${BADGE}" alt="" width="120" height="120"><h2>No orders yet</h2><a class="btn" href="#/menu">Start an order</a></div>` :
  `<div class="orders">${all.map(o => `<article class="card" aria-labelledby="o-${esc(o.order_id)}">
    <div class="order-head"><div><div class="order-id" id="o-${esc(o.order_id)}">${esc(o.order_id)}</div><div class="small muted">Needed by ${esc(niceDate(o.payload.pickup.requested_date))}${o.demo ? ' · demo' : ''}</div></div>
    <span class="status ${ST_CLASS[o.status] || 'st-pending'}" data-status="${esc(o.order_id)}">${esc(o.status)}</span></div>
    <ul class="order-items">${o.payload.items.map(i => `<li>${i.quantity} × ${esc(i.name)}${i.option_label ? ' (' + esc(i.option_label) + ')' : ''}</li>`).join('')}</ul>
    <div class="order-actions"><button class="btn btn-small btn-olive" type="button" data-check="${esc(o.order_id)}">Check status</button>
    <button class="linkbtn" type="button" data-forget="${esc(o.order_id)}">Remove from this device</button>
    ${o.checked_at ? `<span class="small muted">Checked ${esc(new Date(o.checked_at).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }))}</span>` : ''}</div>
  </article>`).join('')}</div>`}
  <section class="section card"><h2>What the statuses mean</h2><ul class="meta">${Object.entries(ST_CLASS).map(([s, c]) => `<li><span class="status ${c}">${s}</span> <span class="small">${ST_DESC[s]}</span></li>`).join('')}</ul></section></div>`;
}

function aboutView() {
  const email = `<a href="mailto:${esc(CONFIG.CONTACT_EMAIL)}">${esc(CONFIG.CONTACT_EMAIL)}</a>`;
  return `<div class="narrow"><h1>About Sydney on the Farm <span class="direct-tag">Direct</span></h1>
  ${comingSoonNotice()}
  <section class="card section"><p>Hi, I'm Sydney! I'm a mom of two, baking with love in my farm kitchen in Parkland County, near Devon, Alberta. I'm always exploring new recipes and perfecting my decorating skills. Baking comes first, with preserves, farm fresh eggs and handmade crafts to come.</p>
    <p><b>Contact:</b> ${email}</p>
    <p><b>Follow along:</b> <a href="${esc(CONFIG.INSTAGRAM_URL)}" rel="noopener">Instagram @sydneybakesonthefarm</a> · <a href="${esc(CONFIG.FACEBOOK_URL)}" rel="noopener">Facebook</a></p>
    <p class="small"><a href="${esc(CONFIG.MAIN_SITE_URL)}">Visit sydneyonthefarm.ca</a></p></section>
  <section class="card section"><h2>Pickup &amp; delivery</h2>
    <p>Orders open Friday and close at the end of the day Tuesday. Pickup is free, on ${esc(pickupDayName() || 'Thursday')}s:</p>
    <ul class="meta">${pickupSpots().map(l => `<li><b>${esc(l.label)}</b>, ${esc(l.times || '')}</li>`).join('')}</ul>
    <p>Delivery is for regular customers only: within Devon and Spruce Grove, on the route between the two towns, or in the Graminia area. Graminia is free. Devon or Spruce Grove is $10, free on orders over $50. Delivery pricing otherwise depends on distance.</p></section>
  <section class="card section"><h2>Home kitchen &amp; food safety</h2>
    <div class="legal"><p>Prepared in a home kitchen that is not subject to inspection.</p><p class="nfr">Not for resale.</p></div>
    <p>Sydney bakes low-risk treats like cookies in her home kitchen. Our kitchen is not subject to inspection. It handles wheat, milk, eggs, nuts and soy. Please tell us about allergies when you order.</p>
    <a class="btn btn-ghost" href="${esc(CONFIG.DISCLAIMER_URL)}">Read the full disclaimer</a></section>
  <section class="card section" id="install"><h2>Install the app</h2>
    <h3>iPhone or iPad</h3>${iosSteps}
    <h3 style="margin-top:.8rem">Android</h3><ol class="steps"><li>Open this page in <b>Chrome</b>.</li><li>Tap <b>Install app</b> (or the ⋮ menu, then <b>Add to Home screen</b> / <b>Install app</b>).</li></ol>
    ${deferredPrompt ? '<button class="btn" type="button" data-install style="margin-top:.6rem">Install app</button>' : ''}
    ${isStandalone() ? '<p class="notice olive small" style="margin-top:.6rem">You\'re using the installed app. 🎉</p>' : ''}</section>
  <section class="card section"><h2>How ordering works</h2>${STEPS}</section>
  ${isDemo() ? `<p class="small muted">Demo mode is on: orders stay on this device.</p>` : ''}</div>`;
}
const notFound = () => `<div class="empty card"><h1>Not found</h1><p>That page isn't here.</p><a class="btn" href="#/">Go home</a></div>`;

/* ---------- router ---------- */
const TITLES = { home: '', menu: 'Menu', product: '', cart: 'Cart', checkout: 'Request order', done: 'Order sent', orders: 'My orders', about: 'Info' };
let first = true;
function route() {
  const [, name = '', arg = ''] = (location.hash || '#/').match(/^#\/?([^/]*)\/?(.*)$/) || [];
  const r = name || 'home', a = decodeURIComponent(arg);
  const views = { home: homeView, menu: menuView, product: () => productView(a), cart: cartView, checkout: checkoutView, done: () => doneView(a), orders: ordersView, about: aboutView };
  $('#toast').classList.remove('show');
  main.innerHTML = (views[r] || notFound)();
  const tab = { product: 'menu', checkout: 'cart', done: 'orders' }[r] || r;
  $$('[data-tab]').forEach(el => el.dataset.tab === tab ? el.setAttribute('aria-current', 'page') : el.removeAttribute('aria-current'));
  const t = r === 'product' ? BY[a]?.name : TITLES[r];
  document.title = (t ? t + ' · ' : '') + 'Sydney on the Farm Direct';
  bind(r, a);
  if (!first) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  first = false;
}

function bind(r, a) {
  $('[data-dismiss-ios]')?.addEventListener('click', e => { store.setPref('iosHintDismissed', true); e.target.closest('section').remove(); });
  $('[data-install]')?.addEventListener('click', promptInstall);
  if (r === 'menu') $$('[data-filter]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.filter; route(); $(`[data-filter="${CSS.escape(filter)}"]`)?.focus(); }));
  if (r === 'product') {
    const f = $('#add-form'); if (!f) return; const q = $('#qty');
    const prod = BY[a], step = qtyStep(prod) || 1, min = minQty(prod), max = maxQtyForRemaining(prod, null, remainingAfterCart());
    $$('[data-step]', f).forEach(b => b.addEventListener('click', () => { const next = (parseFloat(q.value) || min) + Number(b.dataset.step); q.value = snapQtyDown(Math.min(max, Math.max(min, next)), prod) || min; }));
    f.addEventListener('submit', e => { e.preventDefault(); const opt = usesQtyStep(prod) ? null : (f.querySelector('[name=opt]:checked')?.value ?? null); const n = parseFloat(q.value);
      if (!(n > 0)) return; store.addToCart(a, opt, n); toast(`Added ${qtyLabel(n, prod)} of ${prod.name}`); });
  }
  if (r === 'cart') {
    $$('[data-line]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.line, l = store.getCart()[i]; store.setQty(i, l.quantity + Number(b.dataset.d)); route(); $(`[data-line="${i}"][data-d="${b.dataset.d}"]`)?.focus(); }));
    $$('[data-qty]').forEach(inp => inp.addEventListener('change', () => { store.setQty(+inp.dataset.qty, parseFloat(inp.value) || 0); route(); }));
    $$('[data-remove]').forEach(b => b.addEventListener('click', () => { store.setQty(+b.dataset.remove, 0); route(); toast('Removed from cart'); }));
  }
  if (r === 'checkout' && $('#checkout')) { bindCheckout(); const sync = () => { const m = $('[name=method]:checked')?.value; $('#location-field').hidden = m !== 'pickup'; $('#delivery-note').hidden = m !== 'delivery'; }; $$('[name=method]').forEach(x => x.addEventListener('change', sync)); sync(); }
  if (r === 'orders') {
    $$('[data-check]').forEach(b => b.addEventListener('click', () => checkStatus(b.dataset.check, b)));
    $$('[data-forget]').forEach(b => b.addEventListener('click', () => { if (confirm('Remove this order from this device? It will not cancel the order.')) { store.removeOrder(b.dataset.forget); route(); } }));
  }
}

function bindCheckout() {
  const f = $('#checkout'); if (!f || isOrderingClosed(DATA && DATA.ordering)) return;
  const v = id => ($('#' + id).value || '').trim();
  const err = (id, m) => { $('#' + id + '-err').textContent = m || ''; const el = $('#' + id); if (el) el.setAttribute('aria-invalid', m ? 'true' : 'false'); };
  f.addEventListener('input', e => { const id = e.target.id; if (id && $('#' + id + '-err')) err(id, ''); });
  f.addEventListener('submit', async e => {
    e.preventDefault(); ['name', 'email', 'needed', 'ack', 'send', 'location'].forEach(id => err(id, ''));
    let ok = true;
    if (!v('name')) { err('name', 'Please tell us your name.'); ok = false; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email'))) { err('email', v('email') ? "That email address doesn't look right." : 'Please add your email so Sydney can reply.'); ok = false; }
    const nb = v('needed'), min = minNeededBy();
    if (!nb) { err('needed', 'Please choose the date you need your order.'); ok = false; }
    else if (nb < min) { err('needed', `Please choose ${niceDate(min)} or later.`); ok = false; }
    const pd = pickupDayName();
    if (nb && nb >= min && pd && new Date(nb + 'T12:00:00').getDay() !== ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].indexOf(pd)) { err('needed', `Pickup and delivery are on ${pd}s. Please choose ${niceDate(min)} or another ${pd}.`); ok = false; }
    const method = f.querySelector('[name=method]:checked').value, loc = f.querySelector('[name=location]:checked')?.value || '';
    if (method === 'pickup' && !loc) { err('location', 'Please choose a pickup spot.'); ok = false; }
    if (!$('#ack').checked) { err('ack', 'Please tick the box to confirm.'); ok = false; }
    if (!ok) { f.querySelector('[aria-invalid=true]')?.focus(); return; }
    if (v('website')) { location.hash = '#/'; return; } /* honeypot: a bot filled the hidden field; send nothing */

    const cart = store.getCart().filter(l => BY[l.product_id]);
    const payload = {
      schema_version: 1,
      order_id: newOrderId(),
      submitted_at: new Date().toISOString(),
      source: CONFIG.SOURCE,
      customer: { name: v('name'), email: v('email'), phone: v('phone') || null },
      pickup: { requested_date: nb, method, location: method === 'pickup' ? loc : null },
      items: cart.map(l => { const p = BY[l.product_id]; return { product_id: p.slug, name: p.name, option_id: l.option_id, option_label: optLabel(p, l.option_id), quantity: l.quantity, unit_price: unitPrice(p, l.option_id) }; }),
      notes: v('notes') || null,
      allergy_note: v('allergy') || null,
      acknowledgements: { home_kitchen_not_for_resale: true }
    };
    if (isOrderingClosed(DATA && DATA.ordering)) { err('send', (DATA.ordering && DATA.ordering.message) || 'Ordering is closed just now.'); return; }
    if (!isDemo() && !navigator.onLine) { err('send', "You're offline. Your cart is saved, so try again when you're back online."); return; }
    const btn = $('#send'); btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const res = await createOrder(payload);
      store.setPref('customer', payload.customer);
      store.saveOrder({ order_id: res.order_id, status: res.status, demo: !!res.demo, created_at: payload.submitted_at, payload: { ...payload, order_id: res.order_id } });
      store.setCart([]);
      location.hash = '#/done/' + encodeURIComponent(res.order_id);
    } catch (x) {
      err('send', (x && x.message && !/^HTTP |fetch|network|offline/i.test(x.message) && x.message.length < 240) ? x.message : "Sorry, your order didn't go through. Your cart is saved. Please try again in a moment.");
      btn.disabled = false; btn.textContent = 'Send order request';
    }
  });
}

async function checkStatus(id, btn) {
  const o = store.getOrders().find(o => o.order_id === id); if (!o) return;
  if (isDemo() || o.demo) { toast('Demo order: status checks start once ordering is live.'); return; }
  btn.disabled = true; btn.textContent = 'Checking…';
  try {
    const r = await getStatus(id, o.payload.customer.email);
    store.updateOrder(id, { status: r.status, checked_at: new Date().toISOString() });
    route(); toast(`${id}: ${r.status}`);
  } catch { btn.disabled = false; btn.textContent = 'Check status'; toast(navigator.onLine ? "Couldn't check right now. Try again soon." : "You're offline."); }
}

/* ---------- install (Android/Chrome) ---------- */
let deferredPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('#install-btn').hidden = false; });
addEventListener('appinstalled', () => { deferredPrompt = null; $('#install-btn').hidden = true; toast('Farm Direct installed'); });
async function promptInstall() { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice.catch(() => {}); deferredPrompt = null; $('#install-btn').hidden = true; }
$('#install-btn').addEventListener('click', promptInstall);

/* ---------- boot ---------- */
async function boot() {
  $('#demo-banner').hidden = !isDemo();
  updateCount();
  try {
    DATA = await getMenu();
  } catch {
    main.innerHTML = `<div class="empty card"><h1>Can't load the menu</h1><p>Check your connection and try again.</p><button class="btn" type="button" onclick="location.reload()">Try again</button></div>`;
    return;
  }
  DATA.products.forEach(p => BY[p.slug] = p);
  addEventListener('hashchange', route);
  route();
}
boot();

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
