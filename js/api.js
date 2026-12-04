/* Backend API. One configurable ENDPOINT (Google Apps Script web app expected).
 * - createOrder(payload): POST, Content-Type text/plain (a "simple" request, so no CORS preflight,
 *   which Apps Script can't answer). Body is JSON text. Expects {ok:true, order_id, status}.
 * - getStatus(orderId, email): GET ?action=status&order_id=..&email=.. Expects {ok:true, order_id, status, updated_at}.
 * With ENDPOINT empty, checkout is closed unless demo mode is turned on (CONFIG.DEMO or ?demo=1).
 */
import { CONFIG } from './config.js';

export const STATUSES = ['Pending review', 'Accepted / in progress', 'Declined', 'Complete'];

function demoQuery() {
  try { return new URLSearchParams(location.search).get('demo') === '1'; } catch { return false; }
}
/* Explicit test flag only. An empty ENDPOINT no longer turns demo mode on. */
export const isDemo = () => CONFIG.DEMO === true || demoQuery();
export const isEndpointMissing = () => !CONFIG.ENDPOINT && !isDemo();
/* Closed when the backend is not configured yet, or when the live menu says the weekly window is shut / sold out / paused. */
export const isOrderingClosed = (ordering) => isEndpointMissing() || !!(ordering && ordering.open === false);

function timeout(ms) {
  const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal;
}

export async function createOrder(payload) {
  if (isOrderingClosed()) throw new Error('Online ordering is not open yet');
  if (isDemo()) {
    await new Promise(r => setTimeout(r, 400));
    return { ok: true, demo: true, order_id: payload.order_id, status: 'Pending review' };
  }
  const res = await fetch(CONFIG.ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow',
    signal: timeout(20000)
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json().catch(() => ({}));
  if (data.ok === false) throw new Error(data.message || data.error || 'Order was not accepted');
  return { ok: true, order_id: data.order_id || payload.order_id, status: data.status || 'Pending review' };
}

/* Menu. With an ENDPOINT, the live menu comes from Sydney's Google Sheet (?action=products), so prices, photos and
 * availability she changes there show up here within about 5 minutes. If that fails (offline, slow, bad answer) the
 * last good copy saved on this device is used, then the bundled data/products.json. */
const MENU_KEY = 'sotf_menu_cache_v1';
const goodMenu = d => d && Array.isArray(d.products) && d.products.length && Array.isArray(d.categories);
export async function getMenu() {
  if (CONFIG.ENDPOINT && CONFIG.MENU_FROM_ENDPOINT !== false) {
    try {
      const u = new URL(CONFIG.ENDPOINT); u.searchParams.set('action', 'products');
      const res = await fetch(u.toString(), { redirect: 'follow', signal: timeout(8000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!goodMenu(data)) throw new Error('bad menu');
      try { localStorage.setItem(MENU_KEY, JSON.stringify(data)); } catch {}
      return data;
    } catch {
      try { const c = JSON.parse(localStorage.getItem(MENU_KEY)); if (goodMenu(c)) return c; } catch {}
    }
  }
  const res = await fetch(CONFIG.PRODUCTS_URL);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

export async function getStatus(orderId, email) {
  if (isDemo()) return { ok: true, demo: true, order_id: orderId, status: null };
  if (!CONFIG.ENDPOINT) throw new Error('Online ordering is not open yet');
  const u = new URL(CONFIG.ENDPOINT);
  u.searchParams.set('action', 'status');
  u.searchParams.set('order_id', orderId);
  u.searchParams.set('email', email || '');
  const res = await fetch(u.toString(), { redirect: 'follow', signal: timeout(15000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  if (data.ok === false) throw new Error(data.error || 'Not found');
  return { ok: true, order_id: data.order_id || orderId, status: STATUSES.includes(data.status) ? data.status : (data.status || 'Pending review'), updated_at: data.updated_at || null };
}
