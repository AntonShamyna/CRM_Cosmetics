const { Order, OrderItem, Client, Product, DeliveryMethod, PaymentMethod } = require('../models');
const {
  closeOrderAndApplyEffects,
  createOrderWithItemsAndAnalytics,
  ensureStatusTransitionAllowed,
  updateOrderWithItemsAndAnalytics,
  deleteOrderAndReconcile
} = require('../services/orderService');

const orderInclude = [
  { model: Client },
  { model: DeliveryMethod },
  { model: PaymentMethod },
  { model: OrderItem, include: [Product] }
];

async function listOrders(req, res) {
  const orders = await Order.findAll({ include: orderInclude });
  res.json(orders);
}

async function getOrder(req, res) {
  const order = await Order.findByPk(req.params.id, { include: orderInclude });
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
}

async function createOrder(req, res) {
  const order = await createOrderWithItemsAndAnalytics(req.body, req.user.id);
  const created = await Order.findByPk(order.id, { include: orderInclude });
  res.status(201).json(created);
}

async function updateOrder(req, res) {
  const order = await updateOrderWithItemsAndAnalytics(req.params.id, req.body, req.user.id);
  const fresh = await Order.findByPk(order.id, { include: orderInclude });
  res.json(fresh);
}

async function updateOrderStatus(req, res) {
  const status = req.body.status;
  if (!status) return res.status(400).json({ error: 'status is required' });

  const order = await Order.findByPk(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const previousStatus = order.status;
  if (previousStatus === status) return res.json(order);

  ensureStatusTransitionAllowed(previousStatus, status);

  await Order.sequelize.transaction(async (transaction) => {
    order.status = status;
    await order.save({ transaction });
    await closeOrderAndApplyEffects(order, req.user.id, previousStatus, transaction, {
      followUpDelayDays: req.body.followUpDelayDays,
      followUpDelayHours: req.body.followUpDelayHours,
      followUpNote: req.body.followUpNote
    });
  });

  const fresh = await Order.findByPk(order.id, { include: orderInclude });
  res.json(fresh);
}

async function deleteOrder(req, res) {
  await deleteOrderAndReconcile(req.params.id);
  res.status(204).send();
}

module.exports = { listOrders, getOrder, createOrder, updateOrder, updateOrderStatus, deleteOrder, orderInclude };
