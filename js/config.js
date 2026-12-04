/* Sydney on the Farm app settings. This is the only file you normally edit.
 *
 * ENDPOINT: the backend URL (for Google Apps Script: the web app URL ending in /exec).
 *   Leave it '' until the order system is on. Checkout then shows "Online ordering coming soon" and sends nothing.
 * DEMO: set true, or add ?demo=1 to the URL, to test checkout without a backend. Orders stay on this device.
 *   Do not turn this on for the live site.
 */
export const CONFIG = {
  ENDPOINT: '',
  DEMO: false,

  // true = when ENDPOINT is set, load the menu (prices, photos, availability) from Sydney's Google Sheet.
  // The bundled products.json below is the fallback if the Sheet can't be reached.
  MENU_FROM_ENDPOINT: true,

  // Product list. Relative path, so it works at app.sydneyonthefarm.ca/ and at a GitHub Pages sub-path.
  // Keep app/data/products.json in sync with site/assets/data/products.json (same schema).
  PRODUCTS_URL: 'data/products.json',

  // Earliest "needed by" date = today + this many days.
  // 0: the Friday to Tuesday order window and the Thursday pickup day already set the timing (no "days' notice" rule).
  MIN_LEAD_DAYS: 0,

  // Slugs shown under "What's baking this week". Empty = show the seasonal items.
  THIS_WEEK_SLUGS: [],
  THIS_WEEK_NOTE: '',

  // Main website links (the disclaimer page lives on the main site).
  MAIN_SITE_URL: 'https://sydneyonthefarm.ca/',
  DISCLAIMER_URL: 'https://sydneyonthefarm.ca/disclaimer.html',

  CONTACT_EMAIL: 'hi@sydneyonthefarm.ca',
  INSTAGRAM_URL: 'https://www.instagram.com/sydneybakesonthefarm/',
  FACEBOOK_URL: 'https://www.facebook.com/sydneybakesonthefarm',
  // Prices are not set yet: a blank price shows this text. Never invent a price.
  PRICE_PLACEHOLDER: 'Pricing coming soon',

  // Pickup (Thursdays, free). The live Sheet sends the same list in its menu answer; this copy is the fallback.
  PICKUP_DAY: 'Thursday',
  PICKUP_LOCATIONS: [
    { id: 'spruce-grove', label: 'Spruce Grove: Tri Leisure Centre', times: '1 to 2 pm' },
    { id: 'devon', label: 'Devon: ice rink', times: '3:30 to 4:30 pm' }
  ],
  SOURCE: 'app.sydneyonthefarm.ca'
};
