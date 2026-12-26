import Order from "../models/OrderModel.js";

export async function withEbookTransaction(operation, options) {
  const session = await Order.db.startSession();

  try {
    return await session.withTransaction(
      () => operation(session),
      options,
    );
  } finally {
    await session.endSession();
  }
}
