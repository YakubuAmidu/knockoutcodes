import { withEbookTransaction } from "./ebookTransaction.js";
import Order from "../models/OrderModel.js";
import EbookUser from "../models/EbookUserModel.js";
import WebhookEvent from "../models/WebhookEventModel.js";

import {
  isEbookFulfillmentEvent,
  fulfillVerifiedEbookEvent,
  ebookMetadataScope,
  isScopedEbookCandidate,
  isLegacyEbookCandidate,
  ebookWebhookConfiguration,
} from "./ebookWebhookFulfillment.js";

/* =========================================================
   SUPPORTED EVENTS
========================================================= */

const SESSION_EVENTS = new Set([
  "checkout.session.expired",
  "checkout.session.async_payment_failed",
]);

const DISPUTE_EVENTS = new Set([
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
]);

const CHECKOUT_EVENTS = new Set([
  ...SESSION_EVENTS,
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "payment_intent.payment_failed",
]);

const ID_PATTERN = /^[a-f0-9]{24}$/;
const ignored = () => ({ received: true, ignored: true });

/* =========================================================
   VALIDATION HELPERS
========================================================= */

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function markedEbook(metadata) {
  return Boolean(ebookMetadataScope(metadata));
}

function stripeId(value) {
  return typeof value === "string" ? value : value?.id || "";
}

function references(metadata) {
  const scope = ebookMetadataScope(metadata);
  ensure(
    scope && metadata?.requiresShipping === "false",
    "Invalid eBook payment metadata.",
  );

  const { orderId, userId, ebookId } = metadata;

  ensure(
    [orderId, userId, ebookId].every(
      (value) =>
        typeof value === "string" &&
        ID_PATTERN.test(value),
    ),
    "Invalid payment references.",
  );

  return { orderId, userId, ebookId, scope };
}

// Old generic Stripe metadata is recognized only for an existing local
// eBook reservation. Foreign or unrecognized applications cannot write here.
async function ownedReferences(metadata, checkoutId) {
  const scope = ebookMetadataScope(metadata);
  if (!scope) {
    ensure(!isScopedEbookCandidate(metadata), "Invalid KnockoutCodes payment metadata.");
    return null;
  }
  let refs;
  try {
    refs = references(metadata);
  } catch (error) {
    if (scope === "legacy") return null;
    throw error;
  }
  if (scope === "legacy") {
    const query = {
      _id: refs.orderId,
      user: refs.userId,
      paymentMethod: "stripe",
      items: { $elemMatch: {
        product: refs.ebookId,
        productType: "ebook",
        productModel: "Ebook",
        quantity: 1,
      } },
    };
    // For Checkout events an exact Stripe session link is required.
    if (checkoutId !== undefined) query.stripeSessionId = checkoutId;
    if (!await Order.exists(query)) return null;
  }
  return refs;
}

function cents(value) {
  const amount = value * 100;

  ensure(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      Number.isSafeInteger(Math.round(amount)) &&
      Math.abs(amount - Math.round(amount)) < 0.000001,
    "Invalid order amount.",
  );

  return Math.round(amount);
}

function verifyCheckout(checkout, refs, event) {
  const metadata = references(checkout.metadata);

  ensure(
    checkout.mode === "payment" &&
      checkout.currency === "usd" &&
      checkout.livemode === event.livemode &&
      checkout.client_reference_id === refs.userId &&
      metadata.scope === refs.scope &&
      metadata.orderId === refs.orderId &&
      metadata.userId === refs.userId &&
      metadata.ebookId === refs.ebookId,
    "Checkout identity mismatch.",
  );
}

function verifyOrder(order, refs, checkout) {
  const item = order?.items?.[0];

  ensure(
    order &&
      String(order._id) === refs.orderId &&
      String(order.user) === refs.userId &&
      order.stripeSessionId === checkout.id &&
      order.items?.length === 1 &&
      item?.productType === "ebook" &&
      item?.productModel === "Ebook" &&
      String(item.product) === refs.ebookId &&
      item.quantity === 1 &&
      item.currency === "USD" &&
      order.currency === "USD" &&
      order.paymentMethod === "stripe" &&
      order.shipping?.required === false,
    "Reserved order verification failed.",
  );

  ensure(
    !order.ebookCheckoutKey ||
      order.ebookCheckoutKey ===
        `${refs.userId}:${refs.ebookId}`,
    "Checkout reservation mismatch.",
  );

  const amount = cents(order.total);

  ensure(
    amount > 0 &&
      cents(order.subtotal) === amount &&
      cents(item.unitPrice) === amount &&
      cents(order.discount) === 0 &&
      checkout.amount_total === amount &&
      checkout.amount_subtotal === amount,
    "Payment amount mismatch.",
  );

  return amount;
}

function getOrder(orderId) {
  return Order.findById(orderId).select(
    "+ebookCheckoutKey +ebookCheckoutExpiresAt",
  );
}

/* =========================================================
   ATOMIC WEBHOOK PROCESSING
========================================================= */

async function commitEvent(event, operation) {
  try {
    return await withEbookTransaction(
      async (session) => {
        const duplicate = await WebhookEvent.exists({
          eventId: event.id,
        }).session(session);

        if (duplicate) {
          return { received: true, duplicate: true };
        }

        const result = await operation(session);

        await WebhookEvent.create(
          [{
            eventId: event.id,
            eventType: event.type,
          }],
          { session },
        );

        return { received: true, ...result };
      },
      {
        readPreference: "primary",
        writeConcern: { w: "majority" },
      },
    );
  } catch (error) {
    if (
      error?.code === 11000 &&
      await WebhookEvent.exists({ eventId: event.id })
    ) {
      return { received: true, duplicate: true };
    }

    throw error;
  }
}

/* =========================================================
   REVOKE ACCESS WITHOUT DELETING CUSTOMER DATA
========================================================= */

async function revokeAccess(order, refs, reason, session) {
  const ebookUser = await EbookUser.findOne({
    user: refs.userId,
    ebook: refs.ebookId,
  })
    .select("+purchase")
    .session(session);

  if (
    !ebookUser ||
    ebookUser.purchase?.status !== "active" ||
    String(ebookUser.purchase.order) !== String(order._id)
  ) {
    return false;
  }

  ebookUser.purchase.status = "revoked";
  ebookUser.purchase.revokedAt = new Date();
  ebookUser.purchase.revocationReason = reason;

  await ebookUser.save({ session });

  return true;
}

/* =========================================================
   EXPIRED AND FAILED CHECKOUTS
========================================================= */

async function handleSessionEvent(event, stripe) {
  const original = event.data.object;

  if (!markedEbook(original.metadata)) return null;

  const refs = references(original.metadata);

  if (await WebhookEvent.exists({ eventId: event.id })) {
    return { received: true, duplicate: true };
  }

  const checkout = await stripe.checkout.sessions.retrieve(
    original.id,
  );

  ensure(
    checkout.id === original.id,
    "Checkout session mismatch.",
  );

  verifyCheckout(checkout, refs, event);

  if (checkout.payment_status === "paid") {
    return {
      received: true,
      ignored: true,
      reason: "Payment already completed.",
    };
  }

  const expired =
    checkout.status === "expired" &&
    checkout.payment_status === "unpaid";

  const asyncFailed =
    event.type === "checkout.session.async_payment_failed" &&
    checkout.status === "complete" &&
    checkout.payment_status === "unpaid";

  ensure(
    expired || asyncFailed,
    "Checkout failure requires verification.",
  );

  return commitEvent(event, async (session) => {
    const order = await getOrder(refs.orderId).session(session);

    verifyOrder(order, refs, checkout);

    if (
      order.paymentStatus === "paid" ||
      order.paymentStatus === "refunded" ||
      order.status === "refunded"
    ) {
      return { ignored: true };
    }

    if (
      order.paymentStatus === "failed" &&
      order.status === "cancelled" &&
      !order.ebookCheckoutKey
    ) {
      return { alreadyCancelled: true };
    }

    ensure(
      order.paymentStatus === "pending" &&
        ["new", "processing"].includes(order.status),
      "Order requires payment review.",
    );

    if (expired) {
      order.paymentStatus = "failed";
      order.status = "cancelled";

      order.ebookCheckoutKey = undefined;
      order.ebookCheckoutExpiresAt = undefined;

      order.note = "Digital eBook checkout expired unpaid.";

      await order.save({ session });

      return {
        expired: true,
        reservationReleased: true,
      };
    }

    /*
       Asynchronous failure:

       Retain the reservation if Stripe has not confirmed
       expiration, preventing a possible duplicate payment.
    */

    order.paymentStatus = "failed";
    order.status = "on_hold";
    order.note = "Asynchronous eBook payment requires review.";

    await order.save({ session });

    return {
      paymentFailed: true,
      reviewRequired: true,
    };
  });
}

/* =========================================================
   REFUNDS AND DISPUTES
========================================================= */

async function handleFinancialEvent(event, stripe) {
  const object = event.data.object;
  const isRefund = event.type === "charge.refunded";

  const chargeId = isRefund
    ? object.id
    : stripeId(object.charge);

  let intentId = stripeId(object.payment_intent);

  if (!intentId && !isRefund && chargeId) {
    const charge = await stripe.charges.retrieve(chargeId);
    intentId = stripeId(charge.payment_intent);
  }

  if (!intentId) {
    ensure(
      !isScopedEbookCandidate(object.metadata),
      "Missing eBook payment intent.",
    );

    return isLegacyEbookCandidate(object.metadata) ? ignored() : null;
  }

  /*
     Resolve payment ownership using Stripe directly.

     Dispute objects do not necessarily include the
     original Checkout metadata.
  */

  const intent = await stripe.paymentIntents.retrieve(
    intentId,
    { expand: ["latest_charge"] },
  );

  const refs = await ownedReferences(intent.metadata);
  if (!refs) {
    ensure(
      !isScopedEbookCandidate(object.metadata),
      "Payment classification mismatch.",
    );
    return isLegacyEbookCandidate(intent.metadata) ||
      isLegacyEbookCandidate(object.metadata) ? ignored() : null;
  }

  ensure(
    !isScopedEbookCandidate(object.metadata) ||
      ebookMetadataScope(object.metadata) === refs.scope,
    "Payment application mismatch.",
  );

  if (await WebhookEvent.exists({ eventId: event.id })) {
    return { received: true, duplicate: true };
  }

  const charge = intent.latest_charge;

  ensure(
    intent.id === intentId &&
      intent.livemode === event.livemode &&
      intent.status === "succeeded" &&
      intent.currency === "usd" &&
      charge &&
      typeof charge === "object" &&
      charge.id === chargeId &&
      stripeId(charge.payment_intent) === intent.id &&
      charge.livemode === event.livemode &&
      charge.currency === "usd" &&
      charge.paid === true &&
      charge.captured === true,
    "Financial event verification failed.",
  );

  const initialOrder = await getOrder(refs.orderId);

  ensure(
    initialOrder?.stripeSessionId,
    "Original checkout session not found.",
  );

  const checkout = await stripe.checkout.sessions.retrieve(
    initialOrder.stripeSessionId,
  );

  verifyCheckout(checkout, refs, event);

  ensure(
    checkout.payment_status === "paid" &&
      checkout.status === "complete" &&
      stripeId(checkout.payment_intent) === intent.id,
    "Original payment verification failed.",
  );

  return commitEvent(event, async (session) => {
    const order = await getOrder(refs.orderId).session(session);

    const amount = verifyOrder(order, refs, checkout);

    ensure(
      intent.amount === amount &&
        intent.amount_received === amount &&
        charge.amount === amount &&
        charge.amount_captured === amount,
      "Captured payment amount mismatch.",
    );

    ensure(
      !order.transactionId ||
        order.transactionId === intent.id,
      "Payment reference mismatch.",
    );

    const conflictingOrder = await Order.exists({
      _id: { $ne: order._id },
      transactionId: intent.id,
    }).session(session);

    ensure(
      !conflictingOrder,
      "Payment belongs to another order.",
    );

    const refundedAmount = charge.amount_refunded;

    ensure(
      Number.isSafeInteger(refundedAmount) &&
        refundedAmount >= 0 &&
        refundedAmount <= amount &&
        charge.refunded === (refundedAmount === amount),
      "Invalid refund amount.",
    );

    if (isRefund) {
      ensure(
        refundedAmount > 0,
        "Refund is not confirmed.",
      );
    }

    const fullRefund =
      refundedAmount === amount ||
      order.paymentStatus === "refunded";

    const reason =
      refundedAmount > 0 || fullRefund
        ? "refund"
        : "dispute";

    const revoked = await revokeAccess(
      order,
      refs,
      reason,
      session,
    );

    order.transactionId = intent.id;

    if (fullRefund) {
      order.paymentStatus = "refunded";
      order.status = "refunded";

      order.note = "Digital eBook payment fully refunded.";
    } else {
      order.paymentStatus = "paid";
      order.status = "on_hold";

      order.note =
        reason === "refund"
          ? "Partial eBook refund requires review."
          : "eBook payment dispute requires review.";
    }

    /*
       Retain purchase reservation for refunds and disputes.
       Do not automatically reopen purchasing or restore
       access until the payment review is resolved.
    */

    await order.save({ session });

    return {
      fullRefund,
      reviewRequired: !fullRefund,
      accessRevoked: revoked,
    };
  });
}

/* =========================================================
   CENTRAL VERIFIED EBOOK WEBHOOK ROUTER

   Only invoke after Stripe signature verification.
========================================================= */

export async function routeVerifiedEbookWebhook(event, stripe) {
  ensure(
    typeof event?.id === "string" &&
      event.id.startsWith("evt_") &&
      typeof event.livemode === "boolean",
    "Invalid Stripe event.",
  );

  if (CHECKOUT_EVENTS.has(event.type)) {
    const object = event.data?.object;
    ensure(object && typeof object === "object", "Missing Stripe event object.");
    const metadata = object.metadata;
    if (!isScopedEbookCandidate(metadata) && !isLegacyEbookCandidate(metadata)) {
      return null;
    }
    const isCheckout = event.type.startsWith("checkout.session.");
    if (isCheckout) {
      ensure(typeof object.id === "string" && object.id.startsWith("cs_"),
        "Invalid checkout session identifier.");
    }
    const refs = await ownedReferences(metadata, isCheckout ? object.id : undefined);
    if (!refs) return ignored();

    if (isEbookFulfillmentEvent(event)) {
      return fulfillVerifiedEbookEvent(event, stripe);
    }

    if (SESSION_EVENTS.has(event.type)) {
      return handleSessionEvent(event, stripe);
    }

    // Failed card attempts can be retried within the same Checkout.
    return { received: true, paymentAttemptFailed: true, reservationRetained: true };
  }

  if (
    event.type === "charge.refunded" ||
    DISPUTE_EVENTS.has(event.type)
  ) {
    return handleFinancialEvent(event, stripe);
  }

  return null;
}

// Dedicated endpoint: verify the raw request and Stripe mode, then
// process only eBook events. Never fall through to a legacy handler.
export function createEbookWebhookHandler(stripe) {
  return async function ebookWebhookHandler(req, res) {
    const configuration = ebookWebhookConfiguration();
    if (!configuration) {
      return res.status(503).json({ received: false, message: "Webhook unavailable." });
    }

    let event;
    try {
      const signature = req.headers["stripe-signature"];
      if (!Buffer.isBuffer(req.body) || typeof signature !== "string") {
        throw new Error("Invalid webhook request.");
      }
      event = stripe.webhooks.constructEvent(req.body, signature, configuration.secret);
      if (event.livemode !== configuration.livemode) {
        throw new Error("Stripe environment mismatch.");
      }
    } catch {
      return res.status(400).json({ received: false, message: "Webhook verification failed." });
    }

    try {
      const result = await routeVerifiedEbookWebhook(event, stripe);
      return res.status(200).json(result || ignored());
    } catch {
      // No customer identifiers, raw payment payloads or secrets in logs.
      console.error("[EBOOK WEBHOOK] Verified event processing failed.");
      return res.status(500).json({ received: false, message: "Webhook processing failed." });
    }
  };
}
