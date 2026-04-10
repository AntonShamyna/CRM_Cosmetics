const { PaymentMethod, DeliveryMethod, ensureDefaultAdmin, sequelize } = require('../models');
const { DataTypes } = require('sequelize');

const DEFAULT_PAYMENT_METHODS = [
  { code: 'CASH', name: 'Наличные средства' },
  { code: 'CASHLESS', name: 'Безналичные средства' },
  { code: 'COD', name: 'Наложенный платеж' }
];

const DEFAULT_DELIVERY_METHODS = [
  { code: 'BELPOST', name: 'Белпочта', deliveryCost: 0 },
  { code: 'EUROPOST', name: 'Европочта', deliveryCost: 0 },
  { code: 'CDEK', name: 'СДЭК', deliveryCost: 0 },
  { code: 'PICKUP', name: 'Самовывоз', deliveryCost: 0 }
];

async function ensureColumn(tableName, columnName, definition) {
  const queryInterface = sequelize.getQueryInterface();
  const table = await queryInterface.describeTable(tableName);
  if (!table[columnName]) {
    await queryInterface.addColumn(tableName, columnName, definition);
  }
}

async function ensureReferenceCodeColumns() {
  await ensureColumn('PaymentMethods', 'code', { type: DataTypes.STRING, allowNull: true, unique: true });
  await ensureColumn('DeliveryMethods', 'code', { type: DataTypes.STRING, allowNull: true, unique: true });
}

async function upsertPaymentMethod(defaultItem) {
  let row = await PaymentMethod.findOne({ where: { code: defaultItem.code } });
  if (row) {
    if (!row.name) await row.update({ name: defaultItem.name });
    return row;
  }

  row = await PaymentMethod.findOne({ where: { name: defaultItem.name } });
  if (row) {
    if (row.code !== defaultItem.code) await row.update({ code: defaultItem.code });
    return row;
  }

  return PaymentMethod.create(defaultItem);
}

async function upsertDeliveryMethod(defaultItem) {
  let row = await DeliveryMethod.findOne({ where: { code: defaultItem.code } });
  if (row) {
    const patch = {};
    if (!row.name) patch.name = defaultItem.name;
    if (row.deliveryCost == null) patch.deliveryCost = defaultItem.deliveryCost;
    if (Object.keys(patch).length) await row.update(patch);
    return row;
  }

  row = await DeliveryMethod.findOne({ where: { name: defaultItem.name } });
  if (row) {
    const patch = {};
    if (row.code !== defaultItem.code) patch.code = defaultItem.code;
    if (row.deliveryCost == null) patch.deliveryCost = defaultItem.deliveryCost;
    if (Object.keys(patch).length) await row.update(patch);
    return row;
  }

  return DeliveryMethod.create(defaultItem);
}

async function bootstrapDefaults() {
  await ensureDefaultAdmin();
  await ensureReferenceCodeColumns();

  for (const item of DEFAULT_PAYMENT_METHODS) {
    await upsertPaymentMethod(item);
  }

  for (const item of DEFAULT_DELIVERY_METHODS) {
    await upsertDeliveryMethod(item);
  }
}

module.exports = {
  bootstrapDefaults,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_DELIVERY_METHODS
};
