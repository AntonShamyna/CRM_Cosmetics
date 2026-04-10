const { Reminder, Client, Order } = require('../models');

const reminderInclude = [Client, Order];

function buildReminderPayload(body, managerId, fallback = {}) {
  const payload = {
    ...fallback,
    ...body,
    managerId,
    ClientId: body.clientId ?? body.ClientId ?? fallback.ClientId,
    OrderId: body.orderId ?? body.OrderId ?? fallback.OrderId
  };

  if (body.remindAt !== undefined) {
    payload.remindAt = body.remindAt;
  }

  const hasRelativeOffset = body.daysAfterClose !== undefined || body.hoursAfterClose !== undefined;
  if (hasRelativeOffset) {
    const days = Number(body.daysAfterClose || 0);
    const hours = Number(body.hoursAfterClose || 0);
    if (!Number.isFinite(days) || !Number.isFinite(hours) || days < 0 || hours < 0) {
      const err = new Error('daysAfterClose and hoursAfterClose must be non-negative numbers');
      err.statusCode = 400;
      throw err;
    }

    if (!payload.OrderId) {
      const err = new Error('orderId is required when using relative reminder offset');
      err.statusCode = 400;
      throw err;
    }
  }

  return { payload, hasRelativeOffset };
}

async function resolveReminderDate(payload, hasRelativeOffset) {
  if (!hasRelativeOffset) {
    if (!payload.remindAt) {
      const err = new Error('remindAt is required');
      err.statusCode = 400;
      throw err;
    }
    return payload.remindAt;
  }

  const order = await Order.findByPk(payload.OrderId);
  if (!order || !order.closedAt) {
    const err = new Error('Closed order is required for relative reminder offset');
    err.statusCode = 409;
    throw err;
  }

  const days = Number(payload.daysAfterClose || 0);
  const hours = Number(payload.hoursAfterClose || 0);
  return new Date(order.closedAt.getTime() + ((days * 24 + hours) * 60 * 60 * 1000));
}

async function listReminders(req, res) {
  const reminders = await Reminder.findAll({ include: reminderInclude });
  res.json(reminders);
}

async function getReminder(req, res) {
  const reminder = await Reminder.findByPk(req.params.id, { include: reminderInclude });
  if (!reminder) return res.status(404).json({ error: 'Reminder not found' });
  res.json(reminder);
}

async function createReminder(req, res) {
  const { payload, hasRelativeOffset } = buildReminderPayload(req.body, req.user.id, { autoCreated: false });
  const remindAt = await resolveReminderDate(payload, hasRelativeOffset);
  const reminder = await Reminder.create({
    ClientId: payload.ClientId,
    OrderId: payload.OrderId,
    managerId: req.user.id,
    remindAt,
    note: payload.note,
    autoCreated: false
  });
  const created = await Reminder.findByPk(reminder.id, { include: reminderInclude });
  res.status(201).json(created);
}

async function updateReminder(req, res) {
  const reminder = await Reminder.findByPk(req.params.id);
  if (!reminder) return res.status(404).json({ error: 'Reminder not found' });

  const { payload, hasRelativeOffset } = buildReminderPayload(req.body, reminder.managerId, {
    ClientId: reminder.ClientId,
    OrderId: reminder.OrderId,
    remindAt: reminder.remindAt,
    note: reminder.note,
    autoCreated: reminder.autoCreated
  });

  const remindAt = await resolveReminderDate(payload, hasRelativeOffset);
  await reminder.update({
    ClientId: payload.ClientId,
    OrderId: payload.OrderId,
    remindAt,
    note: payload.note,
    autoCreated: payload.autoCreated
  });

  const fresh = await Reminder.findByPk(reminder.id, { include: reminderInclude });
  res.json(fresh);
}

async function deleteReminder(req, res) {
  const reminder = await Reminder.findByPk(req.params.id);
  if (!reminder) return res.status(404).json({ error: 'Reminder not found' });
  await reminder.destroy();
  res.status(204).send();
}

module.exports = { listReminders, getReminder, createReminder, updateReminder, deleteReminder, reminderInclude };
