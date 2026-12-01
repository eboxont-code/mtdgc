/**
 * Shared customer-facing lines about payment, delivery and tracking.
 * Keep these true to what the site does today:
 * - No email is sent by the site (there is no mailer). Do not promise email.
 * - Live listings carry no numeric delivery time. Do not point at one.
 * - The order page shows status, items and total, and takes the payment upload. It does not show codes.
 * - NPR by QR code or bank transfer is the only payment that works. PayID (AUD) is coming soon.
 */
export const DELIVERY_TIMING =
  "Delivery follows payment verification. If it is taking longer than expected, contact support with your order number.";

export const DELIVERY_RESULT =
  "Top-ups are credited to the player or account ID on your order. For a gift card, our team gets the code to you using the contact details on your order. Your order page shows when the order is marked delivered.";

export const PAYMENT_STEPS =
  "Place the order on this site. The order confirmation screen shows the QR code or bank details for the NPR total. Pay that amount, then upload your payment screenshot and transaction reference on your order page. Our team verifies the payment before delivery.";

export const AUD_PAYMENT_NOTE =
  "Paying in Australian dollars by PayID is coming soon and is not open yet. The A$ figure is a reading guide; you pay the NPR total.";

export const ORDER_PAGE_SCOPE =
  "Your order page shows the order status, the items and the total, and is where you upload your payment confirmation.";

export const MISSING_PAYMENT_DETAILS =
  "Payment details are not shown here right now. Do not pay yet: contact support with your order number and we will confirm how to pay.";

export const CREDENTIAL_LINE = "MTDGC never asks for your password, one-time code (OTP), PIN or bank login.";
