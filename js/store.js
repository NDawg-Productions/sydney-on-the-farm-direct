/* Device storage: cart and "My Orders". */
const CART = 'sotf_app_cart_v1', ORDERS = 'sotf_app_orders_v1', PREFS = 'sotf_app_prefs_v1';
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const listeners = new Set();
export const onCartChange = fn => listeners.add(fn);
const emit = () => listeners.forEach(fn => fn(getCart()));

/* cart line: { product_id, option_id|null, quantity } */
export const getCart = () => { const c = read(CART, []); return Array.isArray(c) ? c : []; };
export const setCart = c => { write(CART, c); emit(); };
export const cartCount = () => getCart().reduce((n, l) => n + l.quantity, 0);
export function addToCart(product_id, option_id, quantity) {
  const c = getCart(); const hit = c.find(l => l.product_id === product_id && l.option_id === option_id);
  if (hit) hit.quantity = Math.min(99, hit.quantity + quantity); else c.push({ product_id, option_id, quantity });
  setCart(c);
}
export function setQty(i, q) { const c = getCart(); if (!c[i]) return; if (!(q > 0)) c.splice(i, 1); else c[i].quantity = Math.min(99, q); setCart(c); }

export const getOrders = () => read(ORDERS, []);
export function saveOrder(o) { const all = getOrders().filter(x => x.order_id !== o.order_id); all.unshift(o); write(ORDERS, all.slice(0, 50)); }
export function updateOrder(id, patch) { write(ORDERS, getOrders().map(o => o.order_id === id ? { ...o, ...patch } : o)); }
export function removeOrder(id) { write(ORDERS, getOrders().filter(o => o.order_id !== id)); }

export const getPref = (k, d) => (read(PREFS, {})[k] ?? d);
export const setPref = (k, v) => { const p = read(PREFS, {}); p[k] = v; write(PREFS, p); };
