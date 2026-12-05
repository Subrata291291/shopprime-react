# Zyra Luxe Headless API

This plugin provides the API used by the React storefront.

React-created orders appear in **WooCommerce > Orders** with normal WooCommerce line items, customer billing/shipping details, order notes, and a Zyra Luxe React order panel. Existing orders are unchanged. Headless orders remain payable without a WordPress browser session and are securely returned to the matching account by billing email. The selected carrier is saved as a WooCommerce shipping line, and the payment method is saved as Razorpay. This version also handles authenticated CORS preflight requests.

## Phase 0.5 security notes

- Auth tokens are signed, expiring, and server-revocable (legacy tokens remain valid during transition).
- React-created authenticated orders are associated with the logged-in WordPress/WooCommerce customer ID.
- Guest order lookup requires both order ID and a secure access token (hashed server-side).
- Razorpay webhooks are verified using the raw request body and webhook secret; verification/webhook processing is idempotent and never downgrades paid orders.

## Install

1. Zip the `zyraluxe-headless-api` folder.
2. In WordPress, open **Plugins > Add New > Upload Plugin**.
3. Upload the zip and activate it.
4. Confirm WooCommerce is active.
5. The live React origin `https://shopprime-react.netlify.app` and local Vite origins are already allowed. Add any additional React origin to the `zyra_headless_allowed_origins` filter. For example, in a small site plugin or the active theme:

```php
add_filter('zyra_headless_allowed_origins', function (array $origins): array {
    $origins[] = 'https://your-react-domain.example';
    return $origins;
});
```

For local development, `http://localhost:5173`, `http://localhost:4173`, `http://127.0.0.1:5173`, and `http://127.0.0.1:4173` are already allowed.

## Endpoints

Base URL: `https://zyraluxe.in/wp-json/zyra/v1`

- `POST /auth/register`: `{ username, email, password, name? }`
- `POST /auth/login`: `{ username, password }`
- `POST /auth/logout`: bearer token required
- `GET /auth/me`: bearer token required
- `POST /auth/forgot-password`: `{ email }`
- `POST /orders`: creates a pending WooCommerce order
- `GET /orders`: returns only the authenticated customer's orders
- `GET /orders/{id}`: returns an authenticated customer's order
- `POST /orders/guest`: returns a guest order only when `{ order_id, access_token }` are valid
- `POST /payments/razorpay/order`: creates/reuses a Razorpay order for a pending WooCommerce order
- `POST /payments/razorpay/verify`: verifies Razorpay signature (idempotent)
- `POST /payments/razorpay/webhook`: verifies Razorpay webhook signature and reconciles payment state (idempotent)
- `POST /bookings`: creates a pending WooCommerce order and stores booking fields
- `GET /customer/address`: bearer token required (legacy single default billing/shipping)
- `PUT /customer/address`: `{ billing, shipping }`, bearer token required (legacy)
- `GET /customer/addresses`: list saved addresses
- `POST /customer/addresses`: create address (max 10)
- `PUT /customer/addresses/{id}`: update address
- `DELETE /customer/addresses/{id}`: delete address (requires replacement default when deleting default)
- `POST /customer/addresses/{id}/default`: set default billing/shipping/both

Send the returned token on protected requests:

```text
Authorization: Bearer <token>
```

## Order payload

```json
{
  "items": [
    {
      "product_id": 123,
      "quantity": 2,
      "selectedColor": "Gold",
      "selectedSize": "Medium"
    }
  ],
  "billing": {
    "first_name": "Asha",
    "last_name": "Roy",
    "email": "asha@example.com",
    "phone": "+919999999999",
    "address_1": "12 Park Street",
    "city": "Kolkata",
    "state": "WB",
    "postcode": "700016",
    "country": "IN"
  },
  "shipping": {},
  "payment_method": "cod",
  "payment_method_title": "Cash on delivery"
}
```

The server recalculates totals from WooCommerce products. Client totals are not trusted.

## Booking payload

`POST /bookings` uses the same order payload and accepts:

```json
{
  "booking": {
    "date": "2026-10-01",
    "time": "15:00",
    "timezone": "Asia/Kolkata",
    "service": "Consultation",
    "notes": "Please confirm the appointment"
  }
}
```

Bookings are represented as WooCommerce orders with `_zyra_booking_*` metadata. This is suitable for a simple booking request. For real time-slot availability, staff assignment, conflict prevention, rescheduling, and cancellation rules, WooCommerce Bookings or a dedicated booking model is still required.

## Payment

The plugin creates orders with `pending` status. Connect a real WooCommerce payment gateway before treating an order as paid. Do not send card numbers or CVV values to this API or store them in WordPress.

Razorpay keys are read from WooCommerce Razorpay settings server-side. Webhook signature validation uses the Razorpay webhook secret from WooCommerce Razorpay settings (`webhook_secret`) or the `zyra_headless_razorpay_webhook_secret` filter. Configure the webhook endpoint to:

`https://<your-site>/wp-json/zyra/v1/payments/razorpay/webhook`

Use Razorpay test mode for staging. Do not store live secrets in the frontend.
