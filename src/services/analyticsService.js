const {
  Order,
  OrderItem,
  DailyAnalytics,
  MonthlyAnalytics,
  MonthlyPaymentStat,
  PaymentMethod,
  DeliveryMethod,
  Op
} = require('../models');

// ??? ???? ?????, ????? ????????? ?? ????????, ???? ???? ???????? ???????? ?????? ??? ???????? ???????????.
const COD_PAYMENT_CODE = 'COD';
const EXPECTED_RECEIPT_DELIVERY_CODES = ['BELPOST', 'EUROPOST'];
const ACTIVE_RECEIPT_STATUSES = ['ACCEPTED', 'ASSEMBLED', 'IN_TRANSIT', 'DELIVERED'];

function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function monthBounds(targetMonthKey) {
  const [year, month] = targetMonthKey.split('-').map(Number);
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 1);
  return { start, end };
}

function dayBounds(targetDayKey) {
  const [year, month, day] = targetDayKey.split('-').map(Number);
  const start = new Date(year, month - 1, day);
  const end = new Date(year, month - 1, day + 1);
  return { start, end };
}

// ????????? ??????????? ??????? ?????? ??? ??????????? ??????? ?? ???????? ? ????????? ? ???????? ????????.
async function recalculateExpectedReceipts(targetMonthKey, transaction) {
  const { start: monthStart, end: monthEnd } = monthBounds(targetMonthKey);

  const cod = await PaymentMethod.findOne({
    where: {
      [Op.or]: [
        { code: COD_PAYMENT_CODE },
        { name: 'Наложенный платеж' }
      ]
    },
    transaction
  });

  if (!cod) return 0;

  const methods = await DeliveryMethod.findAll({
    where: {
      [Op.or]: [
        { code: { [Op.in]: EXPECTED_RECEIPT_DELIVERY_CODES } },
        { name: { [Op.in]: ['Белпочта', 'Европочта'] } }
      ]
    },
    transaction
  });

  const methodIds = methods.map((method) => method.id);
  if (methodIds.length === 0) return 0;

  const orders = await Order.findAll({
    where: {
      createdAt: { [Op.gte]: monthStart, [Op.lt]: monthEnd },
      PaymentMethodId: cod.id,
      DeliveryMethodId: { [Op.in]: methodIds },
      status: { [Op.in]: ACTIVE_RECEIPT_STATUSES }
    },
    transaction
  });

  return orders.reduce((sum, order) => sum + Number(order.totalAmount), 0);
}

// ?????????? ?? ???????? ?????? ???????????? ???????, ????? ??? ?????????? ????????????? ????? ?????? ???????.
async function rebuildMonthlyPaymentStats(targetMonthKey, transaction) {
  const { start: monthStart, end: monthEnd } = monthBounds(targetMonthKey);
  const orders = await Order.findAll({
    where: { createdAt: { [Op.gte]: monthStart, [Op.lt]: monthEnd } },
    transaction
  });

  await MonthlyPaymentStat.destroy({ where: { monthKey: targetMonthKey }, transaction });

  const totals = new Map();
  for (const order of orders) {
    if (!order.PaymentMethodId) continue;
    const next = Number(totals.get(order.PaymentMethodId) || 0) + Number(order.totalAmount);
    totals.set(order.PaymentMethodId, next);
  }

  for (const [paymentMethodId, amount] of totals.entries()) {
    await MonthlyPaymentStat.create({
      monthKey: targetMonthKey,
      PaymentMethodId: paymentMethodId,
      amount
    }, { transaction });
  }
}

// ???????? ????????? ????????????? ?? ??????????? ??????? ?? ????????? ?????.
async function rebuildMonthlyAnalytics(targetMonthKey, transaction) {
  const { start: monthStart, end: monthEnd } = monthBounds(targetMonthKey);
  const orders = await Order.findAll({
    where: { createdAt: { [Op.gte]: monthStart, [Op.lt]: monthEnd } },
    include: [OrderItem],
    transaction
  });

  const [monthly] = await MonthlyAnalytics.findOrCreate({
    where: { monthKey: targetMonthKey },
    defaults: { monthKey: targetMonthKey },
    transaction
  });

  const totalOrdersAmount = orders.reduce((sum, order) => sum + Number(order.totalAmount), 0);
  const soldItemsCount = orders.reduce(
    (sum, order) => sum + order.OrderItems.reduce((itemsSum, item) => itemsSum + item.quantity, 0),
    0
  );

  monthly.totalOrdersAmount = totalOrdersAmount;
  monthly.averageCheck = orders.length ? totalOrdersAmount / orders.length : 0;
  monthly.soldItemsCount = soldItemsCount;
  monthly.expectedReceipts = await recalculateExpectedReceipts(targetMonthKey, transaction);
  await monthly.save({ transaction });

  await rebuildMonthlyPaymentStats(targetMonthKey, transaction);
}

// ??????? ????????? ?????? ?????? ??????? ? ??????? ??? ?? ?????????? ????.
async function rebuildDailyAnalytics(targetDayKey, transaction) {
  const { start: dayStart, end: dayEnd } = dayBounds(targetDayKey);
  const orders = await Order.findAll({
    where: { createdAt: { [Op.gte]: dayStart, [Op.lt]: dayEnd } },
    transaction
  });

  const [daily] = await DailyAnalytics.findOrCreate({
    where: { dayKey: targetDayKey },
    defaults: { dayKey: targetDayKey },
    transaction
  });

  const revenue = orders.reduce((sum, order) => sum + Number(order.totalAmount), 0);
  daily.revenue = revenue;
  daily.averageCheck = orders.length ? revenue / orders.length : 0;
  await daily.save({ transaction });
}

async function updateAnalyticsOnOrderCreate(order, transaction) {
  const mKey = monthKey(new Date(order.createdAt));
  const dKey = dayKey(new Date(order.createdAt));
  await rebuildMonthlyAnalytics(mKey, transaction);
  await rebuildDailyAnalytics(dKey, transaction);
}

module.exports = {
  updateAnalyticsOnOrderCreate,
  recalculateExpectedReceipts,
  rebuildMonthlyAnalytics,
  rebuildDailyAnalytics,
  rebuildMonthlyPaymentStats,
  monthKey,
  dayKey,
  monthBounds,
  dayBounds,
  COD_PAYMENT_CODE,
  EXPECTED_RECEIPT_DELIVERY_CODES,
  ACTIVE_RECEIPT_STATUSES
};
