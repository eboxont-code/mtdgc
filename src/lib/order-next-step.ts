export type OrderNextAction = "payment_proof" | "wait" | "support" | "check_delivery" | "none";

export type OrderNextStep = { action: OrderNextAction; message: string };

const NEXT_STEPS: Readonly<Record<string, OrderNextStep>> = {
  pending: { action: "support", message: "Action needed: contact support to confirm the payment step for this order. Do not pay again if you have already paid." },
  pending_payment: { action: "payment_proof", message: "Action needed: pay using the QR or bank details shown at checkout (contact support with your order number if you no longer have them), then upload your screenshot and transaction reference on your order page. If a replacement proof was requested, upload it there; do not pay again. Unpaid orders are cancelled automatically after 24 hours." },
  payment_submitted: { action: "wait", message: "Please wait while our team checks your payment screenshot and reference. Submission is not payment verification. No further action is needed unless our team asks." },
  paid: { action: "wait", message: "Please wait. Payment has been recorded and is moving through verification. Do not pay again." },
  verified: { action: "wait", message: "Payment is verified. Your order is moving to delivery. No further action is needed unless we ask for details." },
  processing: { action: "wait", message: "Your order is being prepared for delivery. No further action is needed unless we ask for details." },
  delivered: { action: "check_delivery", message: "Action needed: check the account you gave us for the top-up, or the code our team gave you. Contact support with your order number if the item is missing or does not match your order." },
  fulfilled: { action: "check_delivery", message: "Action needed: check the account you gave us for the top-up, or the code our team gave you. Contact support with your order number if the item is missing or does not match your order." },
  completed: { action: "check_delivery", message: "Action needed: check the account you gave us for the top-up, or the code our team gave you. Contact support with your order number if the item is missing or does not match your order." },
  rejected: { action: "support", message: "Action needed: contact support about the payment review. Upload a replacement proof only if requested and your order returns to Waiting for payment. Do not pay again without checking." },
  failed: { action: "support", message: "Action needed: contact support to confirm why the order failed and what to do next. Do not pay again without checking." },
  cancelled: { action: "none", message: "No further payment or proof upload is needed for this cancelled order. If you already paid, contact support to confirm how that payment will be handled." },
  refunded: { action: "check_delivery", message: "Action needed: check your payment account for the refund. This order status alone does not confirm a money transfer; contact support if you cannot find it." },
};

export function getOrderNextStep(status: string): OrderNextStep {
  return NEXT_STEPS[status] ?? { action: "support", message: "Action needed: contact support to confirm the next step for this order. Do not make another payment without checking." };
}