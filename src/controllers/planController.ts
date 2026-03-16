import { Response } from 'express';
import { RepaymentPlan } from '../models/RepaymentPlan';
import { PaymentAttempt } from '../models/PaymentAttempt';
import { paystackService } from '../services/paystackService';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { AuthenticatedRequest } from '../types';
import { Types } from 'mongoose';

function calcNextCharge(frequency: string, startDate?: Date): Date {
  const base = startDate || new Date();
  const next = new Date(base);
  switch (frequency) {
    case 'daily': next.setDate(next.getDate() + 1); break;
    case 'weekly': next.setDate(next.getDate() + 7); break;
    case 'biweekly': next.setDate(next.getDate() + 14); break;
    case 'monthly': next.setMonth(next.getMonth() + 1); break;
  }
  return next;
}

export const planController = {
  async createPlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const {
        customerName, customerEmail, customerPhone,
        totalAmount, installmentAmount, totalInstallments,
        frequency, notes, startDate,
      } = req.body;

      if (installmentAmount * totalInstallments !== totalAmount) {
        sendError(res, 'installmentAmount × totalInstallments must equal totalAmount.', 400);
        return;
      }

      const reference = paystackService.generateReference('FP_INIT');
      const callbackUrl = `${process.env.FRONTEND_URL}/dashboard/plans/authorize`;

      const initRes = await paystackService.initializeTransaction({
        email: customerEmail,
        amount: installmentAmount,
        reference,
        metadata: { userId: req.user!.id, customerName, customerPhone },
        callback_url: callbackUrl,
      });

      const nextChargeDate = startDate ? new Date(startDate) : calcNextCharge(frequency);

      const plan = await RepaymentPlan.create({
        userId: new Types.ObjectId(req.user!.id),
        customerName, customerEmail, customerPhone,
        totalAmount, amountPaid: 0,
        installmentAmount, totalInstallments, paidInstallments: 0,
        frequency, status: 'pending_authorization', nextChargeDate, notes,
        paystackInitReference: reference,
      });

      logger.info(`Repayment plan created: ${plan._id} for user ${req.user!.id}`);

      sendSuccess(res, 'Repayment plan created. Complete payment authorization to activate.', {
        plan,
        authorizationUrl: initRes.data.authorization_url,
        reference: initRes.data.reference,
      }, 201);
    } catch (error) {
      logger.error('Create plan error:', error);
      sendError(res, 'Failed to create repayment plan. Please try again.', 500);
    }
  },

  async authorizePlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { planId, reference } = req.body;

      const plan = await RepaymentPlan.findOne({
        _id: planId,
        userId: req.user!.id,
      });

      if (!plan) {
        sendError(res, 'Plan not found.', 404);
        return;
      }

      if (plan.status !== 'pending_authorization') {
        sendError(res, `Plan is already ${plan.status}. Authorization not needed.`, 400);
        return;
      }

      const verifyRes = await paystackService.verifyTransaction(reference);

      if (verifyRes.data.status !== 'success') {
        sendError(res, 'Transaction verification failed. Payment was not successful.', 400);
        return;
      }

      await RepaymentPlan.findByIdAndUpdate(planId, {
        status: 'active',
        paystackAuthorizationCode: verifyRes.data.authorization.authorization_code,
        paystackCustomerCode: verifyRes.data.customer.customer_code,
        cardLast4: verifyRes.data.authorization.last4,
        cardBrand: verifyRes.data.authorization.brand,
        amountPaid: plan.installmentAmount,
        paidInstallments: 1,
        nextChargeDate: calcNextCharge(plan.frequency),
      });

      await PaymentAttempt.create({
        planId: plan._id,
        userId: plan.userId,
        attemptNumber: 1,
        amount: plan.installmentAmount,
        status: 'success',
        paystackReference: reference,
        paystackTransactionId: verifyRes.data.id.toString(),
        retryCount: 0,
        maxRetries: 3,
        gatewayResponse: 'success',
        paidAt: new Date(),
      });

      logger.info(`Plan ${planId} authorized and activated for user ${req.user!.id}`);

      sendSuccess(res, 'Plan authorized and first installment collected successfully.', {
        planId,
        cardLast4: verifyRes.data.authorization.last4,
        cardBrand: verifyRes.data.authorization.brand,
      });
    } catch (error) {
      logger.error('Authorize plan error:', error);
      sendError(res, 'Failed to authorize plan.', 500);
    }
  },

  async getPlans(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, page = '1', limit = '10', search } = req.query;
      const pageNum = parseInt(page as string, 10);
      const limitNum = parseInt(limit as string, 10);
      const skip = (pageNum - 1) * limitNum;

      const query: Record<string, unknown> = { userId: req.user!.id };
      if (status) query.status = status;
      if (search) {
        query.$or = [
          { customerName: { $regex: search, $options: 'i' } },
          { customerEmail: { $regex: search, $options: 'i' } },
        ];
      }

      const [plans, total] = await Promise.all([
        RepaymentPlan.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
        RepaymentPlan.countDocuments(query),
      ]);

      sendSuccess(res, 'Plans retrieved successfully.', plans, 200, {
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
      });
    } catch (error) {
      logger.error('Get plans error:', error);
      sendError(res, 'Failed to retrieve plans.', 500);
    }
  },

  async getPlanById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const plan = await RepaymentPlan.findOne({
        _id: req.params.id,
        userId: req.user!.id,
      });

      if (!plan) {
        sendError(res, 'Plan not found.', 404);
        return;
      }

      const attempts = await PaymentAttempt.find({ planId: plan._id }).sort({ createdAt: -1 });

      sendSuccess(res, 'Plan retrieved successfully.', { plan, attempts });
    } catch (error) {
      logger.error('Get plan error:', error);
      sendError(res, 'Failed to retrieve plan.', 500);
    }
  },

  async pausePlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const plan = await RepaymentPlan.findOne({
        _id: req.params.id,
        userId: req.user!.id,
      });

      if (!plan) {
        sendError(res, 'Plan not found.', 404);
        return;
      }

      if (plan.status !== 'active') {
        sendError(res, `Cannot pause a plan with status: ${plan.status}.`, 400);
        return;
      }

      await RepaymentPlan.findByIdAndUpdate(req.params.id, { status: 'paused' });
      logger.info(`Plan ${req.params.id} paused by user ${req.user!.id}`);
      sendSuccess(res, 'Repayment plan paused successfully.');
    } catch (error) {
      logger.error('Pause plan error:', error);
      sendError(res, 'Failed to pause plan.', 500);
    }
  },

  async resumePlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const plan = await RepaymentPlan.findOne({
        _id: req.params.id,
        userId: req.user!.id,
      });

      if (!plan) {
        sendError(res, 'Plan not found.', 404);
        return;
      }

      if (plan.status !== 'paused') {
        sendError(res, `Cannot resume a plan with status: ${plan.status}.`, 400);
        return;
      }

      const nextChargeDate = calcNextCharge(plan.frequency);
      await RepaymentPlan.findByIdAndUpdate(req.params.id, { status: 'active', nextChargeDate });
      logger.info(`Plan ${req.params.id} resumed by user ${req.user!.id}`);
      sendSuccess(res, 'Repayment plan resumed successfully.', { nextChargeDate });
    } catch (error) {
      logger.error('Resume plan error:', error);
      sendError(res, 'Failed to resume plan.', 500);
    }
  },

  async cancelPlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const plan = await RepaymentPlan.findOne({
        _id: req.params.id,
        userId: req.user!.id,
      });

      if (!plan) {
        sendError(res, 'Plan not found.', 404);
        return;
      }

      if (['completed', 'cancelled'].includes(plan.status)) {
        sendError(res, `Plan is already ${plan.status}.`, 400);
        return;
      }

      const { reason } = req.body || {};

      await RepaymentPlan.findByIdAndUpdate(req.params.id, {
        status: 'cancelled',
        cancellationReason: reason || 'Cancelled by user',
      });
      logger.info(`Plan ${req.params.id} cancelled by user ${req.user!.id}`);
      sendSuccess(res, 'Repayment plan cancelled successfully.');
    } catch (error) {
      logger.error('Cancel plan error:', error);
      sendError(res, 'Failed to cancel plan.', 500);
    }
  },

  async getDashboardStats(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!.id;

      const [statusCounts, recentPlans, recentAttempts] = await Promise.all([
        RepaymentPlan.aggregate([
          { $match: { userId: new Types.ObjectId(userId) } },
          { $group: { _id: '$status', count: { $sum: 1 }, totalAmount: { $sum: '$totalAmount' }, amountPaid: { $sum: '$amountPaid' } } },
        ]),
        RepaymentPlan.find({ userId }).sort({ createdAt: -1 }).limit(5),
        PaymentAttempt.find({ userId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).limit(10),
      ]);

      const stats = {
        pending_authorization: 0, active: 0, paused: 0, completed: 0, failed: 0, cancelled: 0,
        totalRevenue: 0, totalPortfolio: 0,
      };

      for (const s of statusCounts) {
        const key = s._id as keyof typeof stats;
        if (key in stats) (stats as Record<string, number>)[key] = s.count;
        stats.totalRevenue += s.amountPaid;
        stats.totalPortfolio += s.totalAmount;
      }

      sendSuccess(res, 'Dashboard stats retrieved.', { stats, recentPlans, recentAttempts });
    } catch (error) {
      logger.error('Dashboard stats error:', error);
      sendError(res, 'Failed to retrieve dashboard stats.', 500);
    }
  },
};
