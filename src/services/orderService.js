const { sequelize, Order, OrderItem, Product, Client, Reminder, DeliveryMethod, PaymentMethod } = require('../models');
const {
  rebuildDailyAnalytics,
  rebuildMonthlyAnalytics,
  updateAnalyticsOnOrderCreate,
  monthKey,
  dayKey
} = require('./analyticsService');

// ???????? ??????? ????????? ????-????????? ??????: ??????? ???????, ??????????? ? ?????????.
const CLOSED_STATUSES = ['PAID', 'RETURNED'];
const STATUS_TRANSITIONS = {
  ACCEPTED: ['ASSEMBLED', 'IN_TRANSIT', 'DELIVERED', 'PAID', 'RETURNED'],
  ASSEMBLED: ['IN_TRANSIT', 'DELIVERED', 'PAID', 'RETURNED'],
  IN_TRANSIT: ['DELIVERED', 'PAID', 'RETURNED'],
  DELIVERED: ['PAID', 'RETURNED'],
  PAID: [],
  RETURNED: []
};

function createError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function ensureStatusTransitionAllowed(from, to) {
  if (from === to) return;
  const allowed = STATUS_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) throw new Error(`Invalid status transition: ${from} -> ${to}`);
}

function reminderOffsetToMs(days, hours) {
  const totalDays = Number(days || 0);
  const totalHours = Number(hours || 0);
  if (!Number.isFinite(totalDays) || !Number.isFinite(totalHours) || totalDays < 0 || totalHours < 0) {
    throw createError('Reminder offset must be a non-negative number of days/hours');
  }
  return ((totalDays * 24) + totalHours) * 60 * 60 * 1000;
}

async function refreshAnalyticsForOrderDate(createdAt, transaction) {
  await rebuildMonthlyAnalytics(monthKey(new Date(createdAt)), transaction);
  await rebuildDailyAnalytics(dayKey(new Date(createdAt)), transaction);
}

// ????? ???????? ??????? ????????????? ???????, ????? ????? ??????? ? blacklist ??????? ??????.
async function recalculateClientStats(clientId, transaction) {
  if (!clientId) return;

  const client = await Client.findByPk(clientId, { transaction });
  if (!client) return;

  const orders = await Order.findAll({
    where: { ClientId: clientId, status: CLOSED_STATUSES },
    order: [['id', 'ASC']],
    transaction
  });

  client.orderHistory = orders.map((order) => order.id);
  client.totalOrders = orders.length;
  client.isBlacklisted = orders.some((order) => order.status === 'RETURNED');
  await client.save({ transaction });
}

// ??????? ??????? ?????? ????????? ?????? ??????? ?????????? ???????.
async function recalculateProductPurchaseCounts(productIds, transaction) {
  for (const productId of productIds) {
    const product = await Product.findByPk(productId, { transaction });
    if (!product) continue;

    const items = await OrderItem.findAll({
      where: { ProductId: productId },
      include: [{ model: Order, attributes: ['status'] }],
      transaction
    });

    product.purchaseCount = items.reduce(
      (sum, item) => sum + (item.Order && item.Order.status === 'PAID' ? item.quantity : 0),
      0
    );
    await product.save({ transaction });
  }
}

// ????? ?? ?????? ???????????? ??? ???????? ??????? ???????? ? ??????.
async function validateOrderReferences(payload, transaction) {
  if (!payload.deliveryMethodId) {
    throw createError('deliveryMethodId is required');
  }

  if (!payload.paymentMethodId) {
    throw createError('paymentMethodId is required');
  }

  const [deliveryMethod, paymentMethod] = await Promise.all([
    DeliveryMethod.findByPk(payload.deliveryMethodId, { transaction }),
    PaymentMethod.findByPk(payload.paymentMethodId, { transaction })
  ]);

  if (!deliveryMethod) {
    throw createError('Delivery method not found', 404);
  }

  if (!paymentMethod) {
    throw createError('Payment method not found', 404);
  }
}

// ??? ????????? ??????? ?????? ??????? ?????????? ?????? ??????? ?? ?????, ????? ????????? ?????.
async function replaceOrderItems(order, client, items, transaction) {
  if (!Array.isArray(items) || items.length === 0) {
    throw createError('Order must contain at least one item');
  }

  const existingItems = await OrderItem.findAll({ where: { OrderId: order.id }, transaction });
  for (const item of existingItems) {
    const product = await Product.findByPk(item.ProductId, { transaction });
    if (product) {
      product.stockQuantity += item.quantity;
      await product.save({ transaction });
    }
  }
  await OrderItem.destroy({ where: { OrderId: order.id }, transaction });

  let total = 0;
  const touchedProductIds = new Set(existingItems.map((item) => item.ProductId));

  for (const row of items) {
    if (!row.productId || !Number.isInteger(row.quantity) || row.quantity < 1) {
      throw createError('Invalid order item payload');
    }

    const product = await Product.findByPk(row.productId, { transaction });
    if (!product) throw new Error(`Product ${row.productId} not found`);

    const productDiscount = Number(product.discountPercent || 0);
    const clientDiscount = Number(client.personalDiscountPercent || 0);
    const effectiveDiscount = Math.max(0, Math.min(100, productDiscount + clientDiscount));
    const base = Number(product.price) * row.quantity;
    const finalLineAmount = base * (1 - effectiveDiscount / 100);

    await OrderItem.create({
      OrderId: order.id,
      ProductId: product.id,
      quantity: row.quantity,
      unitPrice: product.price,
      itemDiscountPercent: effectiveDiscount,
      finalLineAmount
    }, { transaction });

    product.stockQuantity -= row.quantity;
    await product.save({ transaction });

    total += finalLineAmount;
    touchedProductIds.add(product.id);
  }

  order.totalAmount = total;
  return touchedProductIds;
}

async function createRelativeReminder(order, actorId, transaction, options = {}) {
  const offsetMs = reminderOffsetToMs(options.delayDays, options.delayHours);
  if (offsetMs <= 0) return;

  await Reminder.create({
    ClientId: order.ClientId,
    OrderId: order.id,
    managerId: actorId || order.managerId,
    remindAt: new Date(order.closedAt.getTime() + offsetMs),
    note: options.note,
    autoCreated: Boolean(options.autoCreated)
  }, { transaction });
}

// ??? ??????? ???????? ?????? ??????? ? ????? ?????, ????? ????????? ???????? ??? PAID ? RETURNED.
async function closeOrderAndApplyEffects(order, actorId, previousStatus, transaction, options = {}) {
  const isNowClosed = CLOSED_STATUSES.includes(order.status);
  const wasClosed = CLOSED_STATUSES.includes(previousStatus);
  if (!isNowClosed || wasClosed) return;

  order.closedAt = new Date();
  await order.save({ transaction });

  await recalculateClientStats(order.ClientId, transaction);

  const items = await OrderItem.findAll({ where: { OrderId: order.id }, transaction });
  if (order.status === 'PAID') {
    await recalculateProductPurchaseCounts(items.map((item) => item.ProductId), transaction);
  }

  await createRelativeReminder(order, actorId, transaction, {
    delayDays: 28,
    note: 'Автоматическое напоминание через 4 недели после закрытия заказа',
    autoCreated: true
  });

  if (options.followUpDelayDays !== undefined || options.followUpDelayHours !== undefined) {
    await createRelativeReminder(order, actorId, transaction, {
      delayDays: options.followUpDelayDays,
      delayHours: options.followUpDelayHours,
      note: options.followUpNote || 'Напоминание по закрытому заказу',
      autoCreated: false
    });
  }

  await refreshAnalyticsForOrderDate(order.createdAt, transaction);
}

// ???????? ?????? ????????? ? ??????????, ????? ?????, ??????? ? ????????? ?? ???????????.
async function createOrderWithItemsAndAnalytics(payload, actorId) {
  return sequelize.transaction(async (transaction) => {
    const client = await Client.findByPk(payload.clientId, { transaction });
    if (!client) throw new Error('Client not found');

    await validateOrderReferences(payload, transaction);

    const order = await Order.create({
      ClientId: payload.clientId,
      managerId: actorId,
      DeliveryMethodId: payload.deliveryMethodId,
      PaymentMethodId: payload.paymentMethodId,
      deliveryAddress: payload.deliveryAddress || client.address,
      note: payload.note,
      status: 'ACCEPTED'
    }, { transaction });

    await replaceOrderItems(order, client, payload.items, transaction);
    await order.save({ transaction });
    await updateAnalyticsOnOrderCreate(order, transaction);

    return order;
  });
}

// ?????????? ?????? ???? ???? ????? ??????????, ?????? ??? ??????????? ????????? ????????? ?????.
async function updateOrderWithItemsAndAnalytics(orderId, payload) {
  return sequelize.transaction(async (transaction) => {
    const order = await Order.findByPk(orderId, { include: [OrderItem], transaction });
    if (!order) throw new Error('Order not found');

    if (payload.status && payload.status !== order.status) {
      throw createError('Use PATCH /api/orders/:id/status to change order status');
    }

    const previousClientId = order.ClientId;
    const nextClientId = payload.clientId !== undefined ? payload.clientId : order.ClientId;
    const nextDeliveryMethodId = payload.deliveryMethodId !== undefined ? payload.deliveryMethodId : order.DeliveryMethodId;
    const nextPaymentMethodId = payload.paymentMethodId !== undefined ? payload.paymentMethodId : order.PaymentMethodId;
    const client = await Client.findByPk(nextClientId, { transaction });
    if (!client) throw new Error('Client not found');

    await validateOrderReferences({ deliveryMethodId: nextDeliveryMethodId, paymentMethodId: nextPaymentMethodId }, transaction);

    if (payload.clientId !== undefined) order.ClientId = payload.clientId;
    if (payload.deliveryMethodId !== undefined) order.DeliveryMethodId = payload.deliveryMethodId;
    if (payload.paymentMethodId !== undefined) order.PaymentMethodId = payload.paymentMethodId;
    if (payload.deliveryAddress !== undefined) order.deliveryAddress = payload.deliveryAddress;
    if (payload.note !== undefined) order.note = payload.note;

    let touchedProductIds = new Set();
    if (payload.items !== undefined) {
      touchedProductIds = await replaceOrderItems(order, client, payload.items, transaction);
    }

    await order.save({ transaction });
    await Reminder.update({ ClientId: order.ClientId }, { where: { OrderId: order.id }, transaction });

    await recalculateClientStats(previousClientId, transaction);
    if (previousClientId !== order.ClientId) {
      await recalculateClientStats(order.ClientId, transaction);
    }

    if (touchedProductIds.size > 0 || order.status === 'PAID') {
      const ids = touchedProductIds.size > 0
        ? Array.from(touchedProductIds)
        : order.OrderItems.map((item) => item.ProductId);
      await recalculateProductPurchaseCounts(ids, transaction);
    }

    await refreshAnalyticsForOrderDate(order.createdAt, transaction);
    return order;
  });
}

// ??? ???????? ?????? ?????????? ??????? ?? ????? ? ????????????? ????????? ????????.
async function deleteOrderAndReconcile(orderId) {
  return sequelize.transaction(async (transaction) => {
    const order = await Order.findByPk(orderId, { include: [OrderItem], transaction });
    if (!order) throw new Error('Order not found');

    const touchedProductIds = order.OrderItems.map((item) => item.ProductId);
    for (const item of order.OrderItems) {
      const product = await Product.findByPk(item.ProductId, { transaction });
      if (product) {
        product.stockQuantity += item.quantity;
        await product.save({ transaction });
      }
    }

    await Reminder.destroy({ where: { OrderId: order.id }, transaction });
    await OrderItem.destroy({ where: { OrderId: order.id }, transaction });
    await order.destroy({ transaction });

    await recalculateClientStats(order.ClientId, transaction);
    await recalculateProductPurchaseCounts(touchedProductIds, transaction);
    await refreshAnalyticsForOrderDate(order.createdAt, transaction);
  });
}

module.exports = {
  CLOSED_STATUSES,
  ensureStatusTransitionAllowed,
  closeOrderAndApplyEffects,
  createOrderWithItemsAndAnalytics,
  updateOrderWithItemsAndAnalytics,
  deleteOrderAndReconcile
};
