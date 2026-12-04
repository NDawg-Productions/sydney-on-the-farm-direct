# Sydney on the Farm Direct: customer ordering app (PWA)

Installable web app for **Sydney on the Farm** (Parkland County, Alberta), served by GitHub Pages at **https://app.sydneyonthefarm.ca**. Home-screen name: "Farm Direct". Plain HTML, CSS and JavaScript, with no build step.

## How to update
- Edit files and push to `main`. GitHub Pages republishes in about a minute.
- **After changing any file other than `js/config.js` and `data/products.json`, bump `VERSION` in `sw.js`** so installed apps pick up the change.
- Settings: `js/config.js`. Menu: `data/products.json` (same schema as the main site's file).
- Preview locally: `python3 -m http.server 8080`, then open http://localhost:8080.

## Ordering
`ENDPOINT` in `js/config.js` is **empty**, so the app shows "Online ordering coming soon" and sends nothing. Customers can still browse the menu. To request cookies in the meantime they can email hi@sydneyonthefarm.ca or message Instagram or Facebook. When the order system (Google Apps Script web app, `/exec` URL) is turned on, paste its URL into `ENDPOINT` (and into the main site's `ORDER_ENDPOINT`) and push. The request format is in `docs/ORDER_PAYLOAD.md`.

To test checkout without a backend, set `DEMO: true` in `js/config.js` (don't leave this on for the live site) or open the app with `?demo=1`. In demo mode, orders stay on the device and a banner says they aren't sent.

## Related
The main website is in the repo `sydney-on-the-farm` at https://sydneyonthefarm.ca. More notes, including install steps for Android and iPhone, are in `docs/DEV-NOTES.md`.

## Domain
`CNAME` holds `app.sydneyonthefarm.ca`. Don't delete it. DNS is managed at GoDaddy.
