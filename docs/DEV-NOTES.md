# Sydney on the Farm Direct: customer ordering app (PWA)

This is a static, installable web app, with no build step, frameworks or tracking. It's planned for **https://app.sydneyonthefarm.ca**, hosted on GitHub Pages under **NDawg-Productions**.
- Name: **Sydney on the Farm Direct**. Home-screen label (`short_name`): **Farm Direct**.
- It runs in **demo mode** until `ENDPOINT` is set. In demo mode, orders stay on the device, a banner reads "Demo, orders aren't sent yet", and nothing is sent.

## Files
```
index.html            app shell (all screens, hash routes: #/ #/menu #/product/<slug> #/cart #/checkout #/done/<id> #/orders #/about)
offline.html          shown when offline and the page isn't cached
manifest.webmanifest  name, short_name, colours, icons (any + maskable), display: standalone
sw.js                 service worker (bump VERSION on every release)
CNAME                 app.sydneyonthefarm.ca
.nojekyll             tells GitHub Pages to serve files as-is
css/app.css           brand styles (palette, fonts, AA-checked text colours)
js/config.js          SETTINGS: ENDPOINT, lead time, this week's bakes, links, contact email
js/api.js             backend calls (POST new order as text/plain, GET status)
js/store.js           cart, My Orders and saved details (localStorage on the device)
js/app.js             screens and router
data/products.json    menu (same schema as the main site's file; keep the two identical)
img/, icons/, fonts/  badge, Sydney's photos (webp), app icons, self-hosted fonts (OFL)
ORDER_PAYLOAD.md      the order/status contract shared with the main site
```
Run it locally with `cd app && python3 -m http.server 8080`, then open http://localhost:8080. A service worker needs `http://localhost` or HTTPS.

## Settings (`js/config.js`)
| Setting | What it does |
|---|---|
| `ENDPOINT` | `''` means demo mode. For Google Apps Script, paste the deployed web app URL ending in `/exec`. The same URL goes in the main site's `site/assets/js/config.js` as `ORDER_ENDPOINT`. |
| `MIN_LEAD_DAYS` | The earliest "needed by" date is today plus this many days (now **0**; the Thursday pickup day (`PICKUP_DAY`) and the Friday to Tuesday window set the timing). Also `PICKUP_DAY` and `PICKUP_LOCATIONS`. |
| `THIS_WEEK_SLUGS` | Product slugs for "What's baking this week". When it is empty, items ticked "Baking this week?" in the Sheet show, or else everything orderable. |
| `CONTACT_EMAIL` | Shown on the Info screen. Set to `hi@sydneyonthefarm.ca`. Also `INSTAGRAM_URL` and `FACEBOOK_URL`. |
| `MAIN_SITE_URL`, `DISCLAIMER_URL` | Links to the main site's disclaimer page. |

The service worker fetches `config.js` and `products.json` from the network first, so changes reach customers on their next visit. After changing any **other** file, bump `VERSION` in `sw.js` (for example `sotf-direct-v2`) so installed apps pick it up.

**Apps Script notes:** `api.js` POSTs with `Content-Type: text/plain;charset=utf-8`. That avoids a CORS preflight, which Apps Script can't answer. The JSON comes back after Apps Script's redirect. Deploy with *Execute as: Me* and *Who has access: Anyone*. After editing the script, use **Manage deployments → Edit → New version**, which keeps the same `/exec` URL. The full contract is in `docs/ORDER_PAYLOAD.md`.

## Hosting on GitHub Pages at app.sydneyonthefarm.ca
These steps are based on GitHub's docs: "Managing a custom domain for your GitHub Pages site" (Configuring a subdomain) and "Verifying your custom domain". Nothing has been created or pushed yet.

1. **Verify the domain first** (recommended by GitHub, to prevent takeovers). Go to the NDawg-Productions profile, then **Settings → Pages → Add a domain**, and enter `sydneyonthefarm.ca`. GitHub shows a TXT record (host like `_github-pages-challenge-NDawg-Productions`). Add it in GoDaddy DNS, wait, then click **Verify**. This covers the subdomains too.
2. **Create a repo**, for example `NDawg-Productions/sydney-on-the-farm-app` (public, unless the GitHub plan allows Pages on private repos). Put the **contents of `app/`** at the repo root, including `CNAME` and `.nojekyll`.
3. In the repo, go to **Settings → Pages → Build and deployment**. Set Source to **Deploy from a branch**, Branch to **main**, folder **/(root)**, and save.
4. Under **Custom domain**, enter `app.sydneyonthefarm.ca` and save. When publishing from a branch, this commits a `CNAME` file. One is already included with the same value.
5. **GoDaddy DNS** (Domain → DNS → Add New Record): Type **CNAME**, Name **app**, Value **ndawg-productions.github.io**, TTL 1 hour. Point it at `ndawg-productions.github.io` only, not including the repo name and not the `*.pages.github.io` address. Don't use wildcard (`*`) records.
6. Check it with `dig app.sydneyonthefarm.ca +nostats +nocomments +nocmd`. It should show a CNAME to `ndawg-productions.github.io`. DNS can take up to 24 hours.
7. Back in **Settings → Pages**, tick **Enforce HTTPS** once it's offered. That can take up to 24 hours. The PWA install needs HTTPS.

The main site (`sydneyonthefarm.ca`) can live in a separate repo with its own custom domain. Each repo gets its own CNAME record in GoDaddy, and both point to `ndawg-productions.github.io`.

Because all paths are relative, the app also works from the default address `https://ndawg-productions.github.io/<repo>/`. This was tested at a `/app/` sub-path.

## How customers install it
**Android (Chrome):** open app.sydneyonthefarm.ca. Tap the **Install app** button in the app's top bar, or Chrome's install banner, or **⋮ → Add to Home screen / Install app**. Farm Direct then opens full screen like any other app.

**iPhone/iPad (Safari):** on iPhones, the app shows a dismissible tip on Home, and the steps are always on the Info screen.
1. Open the link in **Safari**. If it opened inside Instagram or Facebook, choose "Open in Safari" first.
2. Tap **•••** next to the address bar, then **Share**. On older iOS, tap the Share button directly.
3. Scroll down and tap **Add to Home Screen**. If it's missing, tap **Edit Actions** and add it.
4. Keep **Open as Web App** on, then tap **Add**.

## Checks done locally (Chrome via Playwright)
- The manifest parses with no errors. Chrome reports **no installability errors** at the root and at a sub-path. The service worker registers and controls the page.
- Offline: the menu still loads from cache. Unknown pages show `offline.html`.
- A full demo order went through: product with an option, cart, checkout validation, confirmation (`SOF-YYMMDD-XXXX`), then My Orders.
- Live mode was tested against a mock Apps Script. The POST was `text/plain` with **no preflight**, the redirect was followed, and the status lookup returned "Accepted / in progress".
- Lighthouse (mobile, local server): Accessibility 100, Best Practices 100, SEO 100, Performance 94. GitHub Pages adds the gzip compression the local server lacks. axe-core found no WCAG A/AA problems on any screen.
- Small red text uses `#963B27` (5.4:1 on blush). Rustic Red `#A8442F` is kept for buttons, which have white text at 5.9:1. Olive text uses `#5C6139`.

The test scripts are in `../app-build-notes/`: `verify.py`, `collage.py`, `live_test.py`, `mock_apps_script.py` and `lh/`.
