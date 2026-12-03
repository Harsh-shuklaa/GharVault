import express from 'express';
import mongoose from 'mongoose';
import GasCylinder from '../models/GasCylinder.js';
import Notification from '../models/Notification.js';
import { getIsConnected } from '../config/db.js';
import { memoryStore } from '../config/seed.js';
import { sendPushToFamily } from '../services/pushNotification.service.js';

const router = express.Router();

const DAY_MS = 24 * 60 * 60 * 1000;

function getFamilyId(req) {
  return String(
    req.familyId ||
      req.user?.familyId ||
      req.headers['x-family-id'] ||
      memoryStore.families?.[0]?._id ||
      'default_family',
  );
}

function getMemList() {
  if (!Array.isArray(memoryStore.gasCylinders)) {
    memoryStore.gasCylinders = [];
  }
  return memoryStore.gasCylinders;
}

function toPlain(doc) {
  return typeof doc?.toObject === 'function' ? doc.toObject() : { ...doc };
}

function computeSummary(records) {
  const completed = records.filter((r) => r.status === 'empty' && typeof r.daysLasted === 'number' && r.daysLasted > 0);
  const avgDurationDays =
    completed.length > 0
      ? Math.round(completed.reduce((sum, r) => sum + r.daysLasted, 0) / completed.length)
      : 45;

  const activeCylinder = records.find((r) => r.status === 'in_use') || null;
  const spareCount = records.filter((r) => r.status === 'spare').length;
  const bookedCount = records.filter((r) => r.status === 'booked').length;

  let activeMetrics = null;
  if (activeCylinder) {
    const startRef = activeCylinder.startedUsingDate || activeCylinder.deliveredDate || activeCylinder.createdAt;
    const startMs = new Date(startRef).getTime();
    const expectedDays = activeCylinder.expectedDays || avgDurationDays;
    const expectedEmptyDate = new Date(startMs + expectedDays * DAY_MS);
    const daysUsed = Math.max(0, Math.floor((Date.now() - startMs) / DAY_MS));
    const daysRemaining = Math.ceil((expectedEmptyDate.getTime() - Date.now()) / DAY_MS);
    const progressPct = Math.min(100, Math.max(0, Math.round((daysUsed / Math.max(1, expectedDays)) * 100)));

    let alertLevel = 'normal';
    if (daysRemaining <= 3) alertLevel = 'critical';
    else if (daysRemaining <= 7) alertLevel = 'warning';

    activeMetrics = {
      daysUsed,
      daysRemaining,
      expectedDays,
      expectedEmptyDate: expectedEmptyDate.toISOString(),
      progressPct,
      alertLevel,
    };
  }

  const currentYear = new Date().getFullYear();
  const thisYearRecords = records.filter((r) => {
    const d = r.deliveredDate || r.startedUsingDate || r.createdAt;
    return d && new Date(d).getFullYear() === currentYear;
  });

  const yearlySpent = thisYearRecords.reduce((sum, r) => sum + (Number(r.pricePaid) || 0), 0);

  const latestWithMeta = records.find((r) => r.provider || r.consumerNumber || r.agencyPhone);

  return {
    avgDurationDays,
    spareCount,
    bookedCount,
    totalLogged: records.length,
    yearlyCount: thisYearRecords.length,
    yearlySpent,
    activeCylinder,
    activeMetrics,
    savedProfile: {
      provider: latestWithMeta?.provider || 'Indane',
      consumerNumber: records.find((r) => r.consumerNumber)?.consumerNumber || '',
      agencyPhone: records.find((r) => r.agencyPhone)?.agencyPhone || '',
      lastPrice: records.find((r) => Number(r.pricePaid) > 0)?.pricePaid || 850,
    },
  };
}

/**
 * Check active ("in_use") cylinders and create a simple 5-day refill notification
 * (both in-app Notification + Web Push) if daysRemaining <= 5.
 * Deduplicated per cylinder using actionType = "GAS_LOW_<cylinderId>".
 */
export async function checkAndNotifyLowGasCylinders(targetFamilyId = null) {
  try {
    const useMongo = getIsConnected() && mongoose.connection.readyState === 1;
    let activeCylinders = [];

    if (useMongo) {
      const query = { status: 'in_use' };
      if (targetFamilyId) query.familyId = String(targetFamilyId);
      const docs = await GasCylinder.find(query);
      activeCylinders = docs.map(toPlain);
    } else {
      activeCylinders = getMemList().filter(
        (c) => c.status === 'in_use' && (!targetFamilyId || String(c.familyId) === String(targetFamilyId))
      );
    }

    const createdNotifs = [];

    for (const cyl of activeCylinders) {
      const startRef = cyl.startedUsingDate || cyl.deliveredDate || cyl.createdAt;
      if (!startRef) continue;
      const startMs = new Date(startRef).getTime();
      if (Number.isNaN(startMs)) continue;

      const expectedDays = Number(cyl.expectedDays) > 0 ? Number(cyl.expectedDays) : 45;
      const expectedEmptyMs = startMs + expectedDays * DAY_MS;
      const daysRemaining = Math.ceil((expectedEmptyMs - Date.now()) / DAY_MS);

      if (daysRemaining > 5) continue;

      const cylId = String(cyl._id || cyl.id);
      const actionKey = `GAS_LOW_${cylId}`;
      const fId = String(cyl.familyId);
      const provider = cyl.provider || 'LPG';

      const title = '🔥 Gas Khatam Hone Wali Hai!';
      let message = '';
      if (daysRemaining > 1) {
        message = `Aapke ${provider} gas cylinder me sirf ~${daysRemaining} din ki gas bachi hai. Time se refill book kar lein!`;
      } else if (daysRemaining === 1) {
        message = `Aapke ${provider} gas cylinder me sirf 1 din ki gas bachi hai. Aaj refill book kar lein!`;
      } else {
        message = `Aapka ${provider} gas cylinder aaj khatam hone wala hai! Agar naya lagaya hai toh Gas Tracker me update karein.`;
      }

      const notifPayload = {
        familyId: fId,
        title,
        message,
        type: daysRemaining <= 2 ? 'CRITICAL' : 'WARNING',
        link: '/gas',
        actionType: actionKey,
        isRead: false,
        createdAt: new Date(),
      };

      if (useMongo && mongoose.Types.ObjectId.isValid(fId)) {
        const exists = await Notification.findOne({ familyId: fId, actionType: actionKey });
        if (exists) continue;
        const saved = await Notification.create(notifPayload);
        createdNotifs.push(toPlain(saved));
      } else {
        if (!Array.isArray(memoryStore.notifications)) {
          memoryStore.notifications = [];
        }
        const exists = memoryStore.notifications.some(
          (n) => String(n.familyId) === fId && n.actionType === actionKey
        );
        if (exists) continue;
        const memNotif = { _id: 'notif_gas_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), ...notifPayload };
        memoryStore.notifications.unshift(memNotif);
        createdNotifs.push(memNotif);
      }

      // Send Web Push notification to all subscribed family phones
      sendPushToFamily(fId, {
        title,
        body: message,
        url: '/gas',
        tag: `gas-low-${cylId}`,
      }).catch(() => {});
    }

    return createdNotifs;
  } catch (err) {
    console.warn('[GasAlert] Check warning:', err.message);
    return [];
  }
}

// GET /api/gas
router.get('/', async (req, res) => {
  try {
    const familyId = getFamilyId(req);
    let cylinders = [];

    if (getIsConnected()) {
      const docs = await GasCylinder.find({ familyId }).sort({ createdAt: -1 });
      cylinders = docs.map(toPlain);
    } else {
      cylinders = getMemList()
        .filter((c) => String(c.familyId) === familyId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    const summary = computeSummary(cylinders);
    res.json({ summary, cylinders });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load gas cylinder data' });
  }
});

// POST /api/gas — log delivery, booking, or active cylinder
router.post('/', async (req, res) => {
  try {
    const familyId = getFamilyId(req);
    const {
      provider = 'Indane',
      consumerNumber = '',
      agencyPhone = '',
      status = 'in_use',
      deliveredDate,
      startedUsingDate,
      expectedDays,
      pricePaid = 0,
      notes = '',
    } = req.body || {};

    const now = new Date();
    const resolvedDelivered = deliveredDate ? new Date(deliveredDate) : now;
    const resolvedStarted =
      status === 'in_use'
        ? startedUsingDate
          ? new Date(startedUsingDate)
          : resolvedDelivered
        : startedUsingDate
          ? new Date(startedUsingDate)
          : null;

    const payload = {
      familyId,
      provider,
      consumerNumber: String(consumerNumber || '').trim(),
      agencyPhone: String(agencyPhone || '').trim(),
      status,
      deliveredDate: status === 'booked' ? null : resolvedDelivered,
      startedUsingDate: resolvedStarted,
      emptyDate: null,
      expectedDays: Number(expectedDays) > 0 ? Number(expectedDays) : 45,
      daysLasted: null,
      pricePaid: Number(pricePaid) || 0,
      notes: String(notes || '').trim(),
      createdBy: req.userId ? String(req.userId) : null,
      createdAt: now,
    };

    let created;
    if (getIsConnected()) {
      // If adding a new active cylinder, automatically mark any previous active cylinder empty
      if (status === 'in_use') {
        const prevActive = await GasCylinder.findOne({ familyId, status: 'in_use' });
        if (prevActive) {
          const prevStart = prevActive.startedUsingDate || prevActive.deliveredDate || prevActive.createdAt;
          const endRef = resolvedStarted || now;
          prevActive.status = 'empty';
          prevActive.emptyDate = endRef;
          prevActive.daysLasted = Math.max(1, Math.round((new Date(endRef).getTime() - new Date(prevStart).getTime()) / DAY_MS));
          await prevActive.save();
        }
      }
      const doc = await GasCylinder.create(payload);
      created = toPlain(doc);
    } else {
      const list = getMemList();
      if (status === 'in_use') {
        const prevActive = list.find((c) => String(c.familyId) === familyId && c.status === 'in_use');
        if (prevActive) {
          const prevStart = prevActive.startedUsingDate || prevActive.deliveredDate || prevActive.createdAt;
          const endRef = resolvedStarted || now;
          prevActive.status = 'empty';
          prevActive.emptyDate = endRef;
          prevActive.daysLasted = Math.max(1, Math.round((new Date(endRef).getTime() - new Date(prevStart).getTime()) / DAY_MS));
        }
      }
      created = { _id: 'gas_' + Date.now(), ...payload };
      list.unshift(created);
    }

    if (status === 'in_use') {
      checkAndNotifyLowGasCylinders(familyId).catch(() => {});
    }

    res.status(201).json({ success: true, cylinder: created });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to save gas cylinder record' });
  }
});

// PATCH /api/gas/:id/deliver — mark a booked cylinder as delivered (spare)
router.patch('/:id/deliver', async (req, res) => {
  try {
    const familyId = getFamilyId(req);
    const { id } = req.params;
    const deliveredDate = req.body?.deliveredDate ? new Date(req.body.deliveredDate) : new Date();

    let updated = null;
    if (getIsConnected()) {
      const doc = await GasCylinder.findOne({ _id: id, familyId });
      if (!doc) return res.status(404).json({ error: 'Gas cylinder record not found' });
      doc.status = 'spare';
      doc.deliveredDate = deliveredDate;
      if (req.body?.pricePaid !== undefined) doc.pricePaid = Number(req.body.pricePaid) || 0;
      await doc.save();
      updated = toPlain(doc);
    } else {
      const list = getMemList();
      const item = list.find((c) => String(c._id) === id && String(c.familyId) === familyId);
      if (!item) return res.status(404).json({ error: 'Gas cylinder record not found' });
      item.status = 'spare';
      item.deliveredDate = deliveredDate;
      if (req.body?.pricePaid !== undefined) item.pricePaid = Number(req.body.pricePaid) || 0;
      updated = item;
    }

    res.json({ success: true, cylinder: updated });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to mark cylinder delivered' });
  }
});

// PATCH /api/gas/:id/start — start using a spare/booked cylinder
router.patch('/:id/start', async (req, res) => {
  try {
    const familyId = getFamilyId(req);
    const { id } = req.params;
    const startDate = req.body?.startedUsingDate ? new Date(req.body.startedUsingDate) : new Date();
    const deliveredDate = req.body?.deliveredDate ? new Date(req.body.deliveredDate) : undefined;

    let updated = null;
    if (getIsConnected()) {
      const prevActive = await GasCylinder.findOne({ familyId, status: 'in_use', _id: { $ne: id } });
      if (prevActive) {
        const prevStart = prevActive.startedUsingDate || prevActive.deliveredDate || prevActive.createdAt;
        prevActive.status = 'empty';
        prevActive.emptyDate = startDate;
        prevActive.daysLasted = Math.max(1, Math.round((startDate.getTime() - new Date(prevStart).getTime()) / DAY_MS));
        await prevActive.save();
      }
      const doc = await GasCylinder.findOne({ _id: id, familyId });
      if (!doc) return res.status(404).json({ error: 'Gas cylinder record not found' });
      doc.status = 'in_use';
      doc.startedUsingDate = startDate;
      if (!doc.deliveredDate) doc.deliveredDate = deliveredDate || startDate;
      await doc.save();
      updated = toPlain(doc);
    } else {
      const list = getMemList();
      const prevActive = list.find((c) => String(c.familyId) === familyId && c.status === 'in_use' && String(c._id) !== id);
      if (prevActive) {
        const prevStart = prevActive.startedUsingDate || prevActive.deliveredDate || prevActive.createdAt;
        prevActive.status = 'empty';
        prevActive.emptyDate = startDate;
        prevActive.daysLasted = Math.max(1, Math.round((startDate.getTime() - new Date(prevStart).getTime()) / DAY_MS));
      }
      const item = list.find((c) => String(c._id) === id && String(c.familyId) === familyId);
      if (!item) return res.status(404).json({ error: 'Gas cylinder record not found' });
      item.status = 'in_use';
      item.startedUsingDate = startDate;
      if (!item.deliveredDate) item.deliveredDate = deliveredDate || startDate;
      updated = item;
    }

    checkAndNotifyLowGasCylinders(familyId).catch(() => {});

    res.json({ success: true, cylinder: updated });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to start cylinder' });
  }
});

// PATCH /api/gas/:id/empty — mark cylinder empty and optionally auto-start spare
router.patch('/:id/empty', async (req, res) => {
  try {
    const familyId = getFamilyId(req);
    const { id } = req.params;
    const emptyDate = req.body?.emptyDate ? new Date(req.body.emptyDate) : new Date();
    const autoStartSpare = req.body?.autoStartSpare !== false;

    let updated = null;
    let startedSpare = null;

    if (getIsConnected()) {
      const doc = await GasCylinder.findOne({ _id: id, familyId });
      if (!doc) return res.status(404).json({ error: 'Gas cylinder record not found' });

      const startRef = doc.startedUsingDate || doc.deliveredDate || doc.createdAt;
      const daysLasted = Math.max(1, Math.round((emptyDate.getTime() - new Date(startRef).getTime()) / DAY_MS));

      doc.status = 'empty';
      doc.emptyDate = emptyDate;
      doc.daysLasted = daysLasted;
      await doc.save();
      updated = toPlain(doc);

      if (autoStartSpare) {
        const spare = await GasCylinder.findOne({ familyId, status: 'spare' }).sort({ createdAt: 1 });
        if (spare) {
          spare.status = 'in_use';
          spare.startedUsingDate = emptyDate;
          await spare.save();
          startedSpare = toPlain(spare);
        }
      }
    } else {
      const list = getMemList();
      const item = list.find((c) => String(c._id) === id && String(c.familyId) === familyId);
      if (!item) return res.status(404).json({ error: 'Gas cylinder record not found' });

      const startRef = item.startedUsingDate || item.deliveredDate || item.createdAt;
      const daysLasted = Math.max(1, Math.round((emptyDate.getTime() - new Date(startRef).getTime()) / DAY_MS));

      item.status = 'empty';
      item.emptyDate = emptyDate;
      item.daysLasted = daysLasted;
      updated = item;

      if (autoStartSpare) {
        const spare = list.find((c) => String(c.familyId) === familyId && c.status === 'spare');
        if (spare) {
          spare.status = 'in_use';
          spare.startedUsingDate = emptyDate;
          startedSpare = spare;
        }
      }
    }

    res.json({ success: true, cylinder: updated, startedSpare });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to mark cylinder empty' });
  }
});

// DELETE /api/gas/:id
router.delete('/:id', async (req, res) => {
  try {
    const familyId = getFamilyId(req);
    const { id } = req.params;

    if (getIsConnected()) {
      const deleted = await GasCylinder.findOneAndDelete({ _id: id, familyId });
      if (!deleted) return res.status(404).json({ error: 'Gas cylinder record not found' });
    } else {
      const list = getMemList();
      const idx = list.findIndex((c) => String(c._id) === id && String(c.familyId) === familyId);
      if (idx === -1) return res.status(404).json({ error: 'Gas cylinder record not found' });
      list.splice(idx, 1);
    }

    res.json({ success: true, deletedId: id });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to delete cylinder record' });
  }
});

export default router;
