const express = require('express');
const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const ExpenseShare = require('../models/ExpenseShare');
const AuditLog = require('../models/AuditLog');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

// Helper to check if database supports replica set transactions
const supportsTransactions = () => {
  try {
    const type = mongoose.connection.client?.topology?.description?.type;
    return type === 'ReplicaSetWithPrimary' || type === 'ReplicaSetNoPrimary' || type === 'Sharded';
  } catch {
    return false;
  }
};

// GET /api/payments — admin: all, user: own
router.get('/', async (req, res, next) => {
  try {
    const { userId, shareId, page = 1, limit = 20 } = req.query;
    const filter = { isVoided: false };
    if (req.user.role !== 'admin') {
      filter.user = req.user._id;
    } else if (userId) {
      filter.user = userId;
    }
    if (shareId) filter.share = shareId;
    const skip = (Number(page) - 1) * Number(limit);
    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate('user', 'name email')
        .populate('recordedBy', 'name')
        .populate({ path: 'expense', select: 'title date restaurantName' })
        .sort({ paymentDate: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Payment.countDocuments(filter)
    ]);
    res.json({ success: true, data: payments, total });
  } catch (err) { next(err); }
});

// POST /api/payments — admin only
router.post('/', adminOnly, async (req, res, next) => {
  let session = null;
  const useTransaction = supportsTransactions();

  if (useTransaction) {
    try {
      session = await mongoose.startSession();
      session.startTransaction();
    } catch {
      session = null;
    }
  }

  try {
    const { shareId, amount, paymentDate, note } = req.body;
    if (!shareId || !amount) {
      if (session) await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'shareId and amount required' });
    }

    const shareQuery = ExpenseShare.findById(shareId);
    if (session) shareQuery.session(session);
    const share = await shareQuery;

    if (!share) {
      if (session) await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Share not found' });
    }
    if (share.status === 'cleared') {
      if (session) await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'This share is already cleared' });
    }

    const payAmt = Number(amount);
    const remaining = share.shareAmount - share.paidAmount;
    if (payAmt > remaining + 0.001) {
      if (session) await session.abortTransaction();
      return res.status(400).json({ success: false, message: `Amount exceeds outstanding balance of Rs. ${remaining.toFixed(2)}` });
    }

    share.paidAmount = Math.round((share.paidAmount + payAmt) * 100) / 100;
    share.status = share.paidAmount >= share.shareAmount ? 'cleared' : 'partial';

    if (session) {
      await share.save({ session });
    } else {
      await share.save();
    }

    const paymentData = {
      expense: share.expense,
      share: shareId,
      user: share.user,
      amount: payAmt,
      recordedBy: req.user._id,
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      note: note || ''
    };

    const payment = session
      ? (await Payment.create([paymentData], { session }))[0]
      : await Payment.create(paymentData);

    if (session) {
      await AuditLog.create([{ action: 'RECORD_PAYMENT', entity: 'Payment', entityId: payment._id, performedBy: req.user._id, details: { shareId, amount: payAmt } }], { session });
      await session.commitTransaction();
    } else {
      await AuditLog.create({ action: 'RECORD_PAYMENT', entity: 'Payment', entityId: payment._id, performedBy: req.user._id, details: { shareId, amount: payAmt } });
    }

    res.status(201).json({ success: true, data: payment });
  } catch (err) {
    if (session) await session.abortTransaction();
    next(err);
  } finally {
    if (session) session.endSession();
  }
});

// POST /api/payments/:id/void — reopen/void a payment (admin only)
router.post('/:id/void', adminOnly, async (req, res, next) => {
  let session = null;
  const useTransaction = supportsTransactions();

  if (useTransaction) {
    try {
      session = await mongoose.startSession();
      session.startTransaction();
    } catch {
      session = null;
    }
  }

  try {
    const paymentQuery = Payment.findById(req.params.id);
    if (session) paymentQuery.session(session);
    const payment = await paymentQuery;

    if (!payment || payment.isVoided) {
      if (session) await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Payment not found or already voided' });
    }

    payment.isVoided = true;
    payment.voidedBy = req.user._id;
    payment.voidReason = req.body.reason || 'Voided by admin';

    if (session) {
      await payment.save({ session });
    } else {
      await payment.save();
    }

    // Recalculate share
    const shareQuery = ExpenseShare.findById(payment.share);
    if (session) shareQuery.session(session);
    const share = await shareQuery;

    if (share) {
      share.paidAmount = Math.max(0, Math.round((share.paidAmount - payment.amount) * 100) / 100);
      share.status = share.paidAmount >= share.shareAmount ? 'cleared' : share.paidAmount > 0 ? 'partial' : 'pending';
      if (session) {
        await share.save({ session });
      } else {
        await share.save();
      }
    }

    if (session) {
      await AuditLog.create([{ action: 'VOID_PAYMENT', entity: 'Payment', entityId: payment._id, performedBy: req.user._id, details: { reason: payment.voidReason } }], { session });
      await session.commitTransaction();
    } else {
      await AuditLog.create({ action: 'VOID_PAYMENT', entity: 'Payment', entityId: payment._id, performedBy: req.user._id, details: { reason: payment.voidReason } });
    }

    res.json({ success: true, message: 'Payment voided and balance recalculated' });
  } catch (err) {
    if (session) await session.abortTransaction();
    next(err);
  } finally {
    if (session) session.endSession();
  }
});

module.exports = router;
