# Order payload contract (app + main site share one backend)

Based on the main site's payload in `site/assets/js/order.js` (schema_version 1). The app sends the **same shape** plus `order_id`. A backend that accepts the site's payload accepts the app's.

## New order: `POST {ENDPOINT}`

- Header: `Content-Type: text/plain;charset=utf-8`. The body is JSON text. Plain text makes it a "simple" CORS request, so there's no preflight. Google Apps Script web apps can't answer a preflight.
- Apps Script answers with a 302 redirect to `script.googleusercontent.com`. `fetch` follows it, and the JSON comes back readable.

```json
{
  "schema_version": 1,
  "order_id": "SOF-261203-F9SX",
  "submitted_at": "2026-12-03T19:35:39.689Z",
  "source": "app.sydneyonthefarm.ca",
  "customer": { "name": "Test Customer", "email": "test@example.com", "phone": "780-555-0100" },
  "pickup": { "requested_date": "2026-12-06", "method": "delivery" },
  "items": [
    { "product_id": "ginger-molasses-crinkle", "name": "Ginger Molasses Crinkle cookies",
      "option_id": "12-pack", "option_label": "12-pack", "quantity": 2, "unit_price": null },
    { "product_id": "hockey-pops", "name": "Hockey Pops",
      "option_id": null, "option_label": null, "quantity": 1, "unit_price": null }
  ],
  "notes": "Blue and white hockey theme please",
  "allergy_note": "Peanut allergy in the house",
  "acknowledgements": { "home_kitchen_not_for_resale": true }
}
```

| Field | Type | Notes |
|---|---|---|
| `schema_version` | number | `1` |
| `order_id` | string | **App only.** `SOF-YYMMDD-XXXX`, made on the device (local date + 4 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`). The site sends none, so the backend should create one in the same format when it's missing. If an ID is already in the sheet, the backend should create a new one and return it. |
| `submitted_at` | ISO-8601 UTC string | |
| `source` | string | `app.sydneyonthefarm.ca` or `sydneyonthefarm.ca` |
| `customer.name` | string | required |
| `customer.email` | string or null | Required in the app, because the accepted and complete emails go here. The site accepts email **or** phone. |
| `customer.phone` | string or null | optional |
| `pickup.requested_date` | `YYYY-MM-DD` | The "needed by" date. The app enforces today + `MIN_LEAD_DAYS` (default 3). The backend should check it too. |
| `pickup.method` | `"pickup"`, `"delivery"` or `"either"` | The site always sends `"pickup"`. Customers are told "delivery/pickup arranged with Sydney directly." |
| `items[]` | array | Each item has `product_id` (the `products.json` slug), `name`, `option_id`/`option_label` (null when there are no options), `quantity` (1–99) and `unit_price` (number, or null = price TBD). |
| `notes` | string or null | max 1000 |
| `allergy_note` | string or null | max 500 |
| `acknowledgements.home_kitchen_not_for_resale` | boolean | Always `true`. The customer ticked the consent box next to the two required Alberta statements. |

Spam: both forms have a hidden honeypot field (`website`). When it's filled in, the client sends nothing. The backend should still check field sizes and rate-limit.

**Response:** `{"ok": true, "order_id": "SOF-261203-F9SX", "status": "Pending review"}`. On an error, send `{"ok": false, "error": "message"}`. The app shows a "try again" message and keeps the cart.

## Status lookup: `GET {ENDPOINT}?action=status&order_id=SOF-...&email=...`

The email has to match the order, so nobody can look up other people's orders by guessing IDs.

**Response:** `{"ok": true, "order_id": "SOF-...", "status": "Accepted / in progress", "updated_at": "2026-12-04T16:00:00Z"}`

`status` is exactly one of: `Pending review`, `Accepted / in progress`, `Declined`, `Complete`. A wrong order ID or email gets `{"ok": false, "error": "not_found"}`.

## Products: `products.json` (schema_version 1)
The site file is `site/assets/data/products.json`. `app/data/products.json` is an identical copy. Its top level has `schema_version`, `currency`, `categories[{id,label}]` and `products[]`. Each product has `slug`, `name`, `description`, `photo` (a base filename, or null), `photo_alt`, `category`, `price` (number, or null shown as "[price TBD]"), `availability` (`available`, `seasonal` or `coming-soon`), `options[{id,label,price}]`, `unit`, `allergens` and `note`. Prices are never made up.

## Still to match up with the main site
1. The site's `order.js` POSTs with `Content-Type: application/json`. With Apps Script that triggers a CORS preflight, which fails. **Switch the site to `text/plain;charset=utf-8`**, like `app/js/api.js`.
2. The site sends no `order_id`, so the backend creates one. Or the site can reuse the app's `newOrderId()` logic, which would let it show the number too.
3. The site has a 1-day minimum on its pickup date. The app uses `MIN_LEAD_DAYS` = 3. Pick one notice period and use it on both.
4. Pickup or delivery: the site only sends `"pickup"`.

## Apps Script outline for the backend job (a sketch, not deployed)
```js
function doPost(e) {
  const o = JSON.parse(e.postData.contents);            // text/plain body
  // validate: name, email/phone, requested_date >= today+3, items 1..50, honeypot n/a
  // o.order_id ||= makeId(); ensure unique in the Orders sheet
  // append row: order_id | submitted_at | status="Pending review" | customer | needed-by | method | items | allergy | notes
  // MailApp.sendEmail(Sydney, "New order " + o.order_id, ...)   // she approves/declines in the sheet
  return ContentService.createTextOutput(JSON.stringify({ ok: true, order_id: o.order_id, status: 'Pending review' }))
    .setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  if (e.parameter.action === 'status') { /* find row by order_id + email; return {ok, order_id, status, updated_at} */ }
}
// onEdit trigger: status -> "Accepted / in progress" emails "accepted"; -> "Complete" emails "ready, delivery arranged with Sydney directly".
```
Deploy it as a Web app with **Execute as: Me** and **Who has access: Anyone**. Then put the `/exec` URL in `app/js/config.js` as `ENDPOINT` and in `site/assets/js/config.js` as `ORDER_ENDPOINT`.


## Menu from the Sheet: `GET {ENDPOINT}?action=products`

When `ENDPOINT` is set, the menu (prices, availability, photos, descriptions, allergens, sort order, "baking this week") is read from the Products tabs of Sydney's Google Sheet. The response has the same shape as `products.json` (`schema_version`, `currency`, `categories`, `products`), cached on the server for about 5 minutes. Additive fields: `generated_at`, `this_week_note`, and per product `featured` (boolean) and, when the picture comes from Sydney's Drive photo folder, `photo_url` / `photo_thumb_url` (a Google thumbnail address) plus `photo_url_alt` / `photo_thumb_url_alt` (a second address to try if the first fails). `photo` is still the bundled picture name (or null). Hidden products are not sent. Sizes Sydney has turned off are left out.
If the call fails, the client falls back to the last good copy saved on the device, then to the bundled `products.json`. The server **ignores** `unit_price` in orders and prices every line from the Sheet; it also refuses items that are Hidden, Coming soon, unknown, or whose size is turned off (`error: "unavailable_item"`).
