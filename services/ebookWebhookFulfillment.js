import { withEbookTransaction } from "./ebookTransaction.js";
import Order from "../models/OrderModel.js";
import EbookUser from "../models/EbookUserModel.js";
import WebhookEvent from "../models/WebhookEventModel.js";

/* =========================================================
   CONSTANTS
========================================================= */

const FULFILLMENT_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);

const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/;

export const EBOOK_APPLICATION = "knockoutcodes";
export const EBOOK_PAYMENT_KIND = "knockoutcodes_ebook";

export function isScopedEbookCandidate(metadata) {
  return metadata?.type === EBOOK_PAYMENT_KIND ||
    metadata?.kind === EBOOK_PAYMENT_KIND;
}

export function isLegacyEbookCandidate(metadata) {
  return metadata?.type === "ebook" || metadata?.kind === "ebook";
}

export function ebookMetadataScope(metadata) {
  if (
    metadata?.type === EBOOK_PAYMENT_KIND &&
    metadata?.kind === EBOOK_PAYMENT_KIND &&
    metadata?.application === EBOOK_APPLICATION
  ) return "knockoutcodes";

  // Previously issued Checkouts had no application marker.
  // The router verifies a matching local reservation before processing.
  if (
    metadata?.type === "ebook" &&
    metadata?.kind === "ebook" &&
    !Object.prototype.hasOwnProperty.call(metadata, "application")
  ) return "legacy";

  return null;
}

export function ebookWebhookConfiguration(env = process.env) {
  const secret = env.STRIPE_EBOOK_WEBHOOK_SECRET || "";
  const key = env.STRIPE_SECRET_KEY || "";
  const livemode = /^(sk|rk)_live_/.test(key);
  const testmode = /^(sk|rk)_test_/.test(key);
  if (
    !/^whsec_[a-zA-Z0-9]+$/.test(secret) ||
    secret === (env.STRIPE_WEBHOOK_SECRET || "").trim() ||
    (!livemode && !testmode) ||
    (env.NODE_ENV === "production" && !livemode)
  ) return null;
  return { secret, livemode };
}

/* =========================================================
   INTERNAL HELPERS
========================================================= */

function requireCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function getStripeId(value) {
  if (typeof value === "string") return value;

  return value?.id || "";
}

function toCents(value) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return null;
  }

  const amount = value * 100;
  const rounded = Math.round(amount);

  if (
    !Number.isSafeInteger(rounded) ||
    Math.abs(amount - rounded) > 0.000001
  ) {
    return null;
  }

  return rounded;
}

/* =========================================================
   EBOOK EVENT RECOGNITION
========================================================= */

export function isEbookFulfillmentEvent(event) {
  if (!FULFILLMENT_EVENTS.has(event?.type)) {
    return false;
  }

  const metadata = event?.data?.object?.metadata;

  return Boolean(ebookMetadataScope(metadata));
}

/* =========================================================
   METADATA VALIDATION
========================================================= */

function validateMetadata(metadata) {
  const scope = ebookMetadataScope(metadata);
  requireCondition(scope, "Invalid eBook payment classification.");

  const { userId, ebookId, orderId } = metadata;

  requireCondition(
    [userId, ebookId, orderId].every(
      (value) =>
        typeof value === "string" &&
        OBJECT_ID_PATTERN.test(value),
    ),
    "Invalid eBook payment identifiers.",
  );

  requireCondition(
    metadata.requiresShipping === "false",
    "Invalid eBook shipping configuration.",
  );

  return { userId, ebookId, orderId, scope };
}

function sameMetadata(first, second) {
  return (
    first.scope === second.scope &&
    first.userId === second.userId &&
    first.ebookId === second.ebookId &&
    first.orderId === second.orderId
  );
}

/* =========================================================
   RESERVED ORDER VALIDATION
========================================================= */

function validateOrder(order, checkout, references, intent) {
  const { userId, ebookId } = references;
  const item = order?.items?.[0];

  requireCondition(
    order &&
      String(order.user) === userId &&
      order.items?.length === 1 &&
      item?.productType === "ebook" &&
      item?.productModel === "Ebook" &&
      String(item.product) === ebookId &&
      item.quantity === 1,
    "Invalid eBook order reservation.",
  );

  requireCondition(
    order.ebookCheckoutKey === `${userId}:${ebookId}` &&
      order.ebookCheckoutExpiresAt &&
      order.stripeSessionId === checkout.id &&
      order.paymentMethod === "stripe" &&
      order.shipping?.required === false,
    "eBook checkout reservation mismatch.",
  );

  requireCondition(
    order.currency === "USD" &&
      item.currency === "USD" &&
      checkout.currency === "usd" &&
      intent.currency === "usd",
    "Payment currency mismatch.",
  );

  const amount = toCents(order.total);

  requireCondition(
    amount !== null &&
      amount > 0 &&
      toCents(order.subtotal) === amount &&
      toCents(item.unitPrice) === amount &&
      toCents(order.discount) === 0,
    "Invalid reserved eBook price.",
  );

  requireCondition(
    checkout.amount_total === amount &&
      checkout.amount_subtotal === amount &&
      intent.amount === amount &&
      intent.amount_received === amount,
    "Stripe payment amount mismatch.",
  );

  requireCondition(
    !order.transactionId ||
      order.transactionId === intent.id,
    "Order payment reference mismatch.",
  );

  return amount;
}

/* =========================================================
   VERIFIED STRIPE WEBHOOK FULFILLMENT

   IMPORTANT:
   Call only after Stripe verifies the webhook signature.
   Never expose this function as a public checkout endpoint.
========================================================= */

export async function fulfillVerifiedEbookEvent(event, stripe) {
  requireCondition(
    isEbookFulfillmentEvent(event),
    "Unsupported eBook fulfillment event.",
  );

  requireCondition(
    typeof event.id === "string" &&
      event.id.startsWith("evt_"),
    "Invalid Stripe event identifier.",
  );

  const alreadyProcessed = await WebhookEvent.exists({
    eventId: event.id,
  });

  if (alreadyProcessed) {
    return { received: true, duplicate: true };
  }

  const eventCheckout = event.data.object;

  const references = validateMetadata(eventCheckout.metadata);

  requireCondition(
    typeof eventCheckout.id === "string" &&
      eventCheckout.id.startsWith("cs_"),
    "Invalid Stripe checkout identifier.",
  );

  /* =========================
     RETRIEVE VERIFIED PAYMENT
  ========================= */

  const checkout = await stripe.checkout.sessions.retrieve(
    eventCheckout.id,
    {
      expand: ["payment_intent.latest_charge"],
    },
  );

  const currentReferences = validateMetadata(checkout.metadata);

  requireCondition(
    checkout.id === eventCheckout.id &&
      checkout.mode === "payment" &&
      checkout.client_reference_id === references.userId &&
      checkout.livemode === event.livemode &&
      sameMetadata(references, currentReferences),
    "Stripe checkout verification failed.",
  );

  if (
    checkout.payment_status === "unpaid" &&
    event.type === "checkout.session.completed"
  ) {
    return { received: true, pendingPayment: true };
  }

  requireCondition(
    checkout.status === "complete" &&
      checkout.payment_status === "paid",
    "Checkout payment has not been completed.",
  );

  const intent = checkout.payment_intent;

  requireCondition(
    intent &&
      typeof intent === "object" &&
      typeof intent.id === "string" &&
      intent.id.startsWith("pi_") &&
      intent.status === "succeeded" &&
      intent.livemode === event.livemode,
    "Payment intent verification failed.",
  );

  requireCondition(
    sameMetadata(
      references,
      validateMetadata(intent.metadata),
    ),
    "Payment intent metadata mismatch.",
  );

  const charge = intent.latest_charge;

  requireCondition(
    charge &&
      typeof charge === "object" &&
      getStripeId(charge.payment_intent) === intent.id &&
      charge.livemode === event.livemode &&
      charge.currency === "usd" &&
      charge.status === "succeeded" &&
      charge.paid === true &&
      charge.captured === true &&
      charge.refunded === false &&
      charge.amount_refunded === 0 &&
      charge.disputed === false,
    "Payment requires refund or dispute review.",
  );

  /* =========================
     ATOMIC FULFILLMENT
  ========================= */

  try {
    return await withEbookTransaction(
      async (dbSession) => {
        const existingEvent = await WebhookEvent.exists({
          eventId: event.id,
        }).session(dbSession);

        if (existingEvent) {
          return { received: true, duplicate: true };
        }

        const order = await Order.findById(references.orderId)
          .select("+ebookCheckoutKey +ebookCheckoutExpiresAt")
          .session(dbSession);

        const amount = validateOrder(
          order,
          checkout,
          references,
          intent,
        );

        requireCondition(
          charge.amount === amount &&
            charge.amount_captured === amount,
          "Captured payment amount mismatch.",
        );

        const conflictingOrder = await Order.exists({
          _id: { $ne: order._id },
          transactionId: intent.id,
        }).session(dbSession);

        requireCondition(
          !conflictingOrder,
          "Payment already belongs to another order.",
        );

        let ebookUser = await EbookUser.findOne({
          user: references.userId,
          ebook: references.ebookId,
        })
          .select("+purchase")
          .session(dbSession);

        const purchase = ebookUser?.purchase;

        /* =========================
           PREVIOUSLY FULFILLED ORDER
        ========================= */

        if (
          order.paymentStatus === "paid" &&
          order.status === "completed"
        ) {
          requireCondition(
            order.transactionId === intent.id &&
              purchase?.status === "active" &&
              String(purchase.order) === String(order._id),
            "Previous fulfillment requires review.",
          );

          await WebhookEvent.create(
            [
              {
                eventId: event.id,
                eventType: event.type,
              },
            ],
            { session: dbSession },
          );

          return {
            received: true,
            alreadyFulfilled: true,
          };
        }

        /* =========================
           PAYMENT AND ACCESS SAFETY
        ========================= */

        requireCondition(
          order.paymentStatus === "pending" &&
            ["new", "processing"].includes(order.status),
          "Order is not eligible for fulfillment.",
        );

        requireCondition(
          !purchase ||
            purchase.status === "none",
          "Existing purchase requires review.",
        );

        /* =========================
           GRANT EBOOK ACCESS
        ========================= */

        if (!ebookUser) {
          ebookUser = new EbookUser({
            user: references.userId,
            ebook: references.ebookId,
          });
        }

        ebookUser.purchase = {
          status: "active",
          order: order._id,
          grantedAt: new Date(),
          revokedAt: null,
          revocationReason: "",
        };

        await ebookUser.save({ session: dbSession });

        /* =========================
           COMPLETE RESERVED ORDER
        ========================= */

        order.paymentStatus = "paid";
        order.status = "completed";
        order.transactionId = intent.id;

        await order.save({ session: dbSession });

        /* =========================
           RECORD COMPLETED EVENT

           This record is committed only if both
           payment fulfillment and access succeed.
        ========================= */

        await WebhookEvent.create(
          [
            {
              eventId: event.id,
              eventType: event.type,
            },
          ],
          { session: dbSession },
        );

        return {
          received: true,
          fulfilled: true,
        };
      },
      {
        readPreference: "primary",
        writeConcern: { w: "majority" },
      },
    );
  } catch (error) {
    if (
      error?.code === 11000 &&
      (await WebhookEvent.exists({ eventId: event.id }))
    ) {
      return { received: true, duplicate: true };
    }

    throw error;
  }
}
