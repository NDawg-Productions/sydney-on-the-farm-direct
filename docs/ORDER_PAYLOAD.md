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
  "pickup": { "requested_date": "2026-12-10", "method": "pickup", "location": "devon" },
  "items": [
    { "product_id": "chocolate-chip", "name": "Chocolate Chip cookies",
      "option_id": null, "option_label": null, "quantity": 1.5, "unit_price": null },
    { "product_id": "double-chocolate-chip", "name": "Double Chocolate Chip cookies",
      "option_id": null, "option_label": null, "quantity": 0.5, "unit_price": null }
  ],
  "notes": "Please pack in two boxes",
  "allergy_note": "Peanut allergy in the house",
  "acknowledgements": { "home_kitchen_not_for_resale": true }
}
```

| Field | Type | Notes |
|---|---|---|
| `schema_version` | number | `1` |
| `order_id` | string | `SOF-YYMMDD-XXXX`, made on the device (local date + 4 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`). Both the app and the website send one. If it is missing, the backend creates one in the same format. A retry of the same id + email + submitted_at is treated as a duplicate; a collision with a different order gets a new id. |
| `submitted_at` | ISO-8601 UTC string | |
| `source` | string | `app.sydneyonthefarm.ca` or `sydneyonthefarm.ca` |
| `customer.name` | string | required |
| `customer.email` | string or null | Required on both clients (and by default on the server: `REQUIRE_CUSTOMER_EMAIL`). Status emails go here. |
| `customer.phone` | string or null | optional |
| `pickup.requested_date` | `YYYY-MM-DD` | The pickup / delivery date. The app enforces today + `MIN_LEAD_DAYS` (now 0) and the Settings `PICKUP_DAY` (Thursday). The backend checks both too. |
| `pickup.method` | `"pickup"` or `"delivery"` (`"either"` is still accepted) | Pickup is free. Delivery is for regular customers only (Devon, Spruce Grove, the road between, or Graminia). |
| `pickup.location` | `"spruce-grove"`, `"devon"` or `null` | Required for pickup; `null` for delivery. See `ordering.pickup_locations` in the menu answer. |
| `items[]` | array | Each item has `product_id` (the slug), `name`, `option_id`/`option_label` (null when there are no options or when the product uses a quantity step), `quantity` and `unit_price` (number, or null = price TBD). Quantity may be fractional when the product has a Qty step (cookies: `0.5`, `1`, `1.5`, … dozen). The server refuses amounts off that grid, below Min qty, or that would go over the weekly dozen cap. |
| `notes` | string or null | max 1000 |
| `allergy_note` | string or null | max 500 |
| `acknowledgements.home_kitchen_not_for_resale` | boolean | Always `true`. The customer ticked the consent box next to the two required Alberta statements. |

Spam: both forms have a hidden honeypot field (`website`). When it's filled in, the client sends nothing. The backend should still check field sizes and rate-limit.

**Response:** `{"ok": true, "order_id": "SOF-261203-F9SX", "status": "Pending review", "status_code": "pending_review"}`. On an error: `{"ok": false, "error": "validation_error"|"lead_time"|"unavailable_item"|"rate_limited"|"orders_closed"|"quota_exceeded"|"server_error", "message": "…"}`. Both clients keep the cart and show `message` (for example "only 1.5 dozen left this week").

## Status lookup: `GET {ENDPOINT}?action=status&order_id=SOF-...&email=...`

The email has to match the order, so nobody can look up other people's orders by guessing IDs.

**Response:** `{"ok": true, "order_id": "SOF-...", "status": "Accepted / in progress", "updated_at": "2026-12-04T16:00:00Z"}`

`status` is exactly one of: `Pending review`, `Accepted / in progress`, `Declined`, `Complete`. A wrong order ID or email gets `{"ok": false, "error": "not_found"}`.

## Products: `products.json` (schema_version 1)
The site file is `site/assets/data/products.json`. `app/data/products.json` is an identical copy. Its top level has `schema_version`, `currency`, `categories[{id,label}]` and `products[]`. Each product has `slug`, `name`, `description`, `photo` (a base filename, or null), `photo_alt`, `category`, `price` (number, or null shown as "[price TBD]"), `availability` (`available`, `seasonal` or `coming-soon`), `options[{id,label,price,dozens_per_unit}]`, `unit`, `allergens`, `note`, and optional `dozens_per_unit`, `min_qty`, `qty_step`. Cookies use `dozens_per_unit: 1`, `min_qty: 0.5`, `qty_step: 0.5`, `unit: "dozen"`. Prices are never made up.

The website and the app now send the same payload shape. See `backend/SITE_MISMATCHES.md` for any leftover notes.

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

When `ENDPOINT` is set, the menu is read from the Products tabs of Sydney's Google Sheet. The response has the same shape as `products.json`, cached on the server for about 5 minutes. Additive fields: `generated_at`, `this_week_note`, per product `featured`, `dozens_per_unit`, `min_qty`, `qty_step`, Drive photo URLs (`photo_url` / `photo_thumb_url` and the `_alt` fallbacks), and a fresh **`ordering`** object on every request (`open`, `remaining_dozens`, `quota_dozens`, `used_dozens`, `message`, `message_short`, `next_open`, `paused`, `in_window`, `sold_out`, `pickup_day`, `pickup_note`, `uncounted_products`). `GET ?action=status_week` returns just that object. Hidden products are not sent. Sizes Sydney has turned off are left out.
If the call fails, the client falls back to the last good copy saved on the device, then to the bundled `products.json`. The server **ignores** `unit_price` in orders and prices every line from the Sheet; it also refuses items that are Hidden, Coming soon, unknown, or whose size is turned off (`error: "unavailable_item"`), orders sent outside the weekly window or while paused (`orders_closed`), and orders that would go over the weekly dozen cap (`quota_exceeded`).
