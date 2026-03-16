import { Response } from 'express';
import { PaymentAttempt } from '../models/PaymentAttempt';
import { RepaymentPlan } from '../models/RepaymentPlan';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { AuthenticatedRequest } from '../types';
import { Types } from 'mongoose';

export const paymentsController = {
  async getAllAttempts(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { status, page = '1', limit = '20' } = req.query;
      const pageNum = parseInt(page as string, 10);
      const limitNum = parseInt(limit as string, 10);
      const skip = (pageNum - 1) * limitNum;

      const query: Record<string, unknown> = {
        userId: new Types.ObjectId(req.user!.id),
      };
      if (status) query.status = status;

      const [attempts, total] = await Promise.all([
        PaymentAttempt.find(query)
          .populate('planId', 'customerName customerEmail frequency totalInstallments')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limitNum),
        PaymentAttempt.countDocuments(query),
      ]);

      sendSuccess(res, 'Payment attempts retrieved successfully.', attempts, 200, {
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum),
        },
      });
    } catch (error) {
      logger.error('Get all attempts error:', error);
      sendError(res, 'Failed to retrieve payment attempts.', 500);
    }
  },

  async getAttemptById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const attempt = await PaymentAttempt.findOne({
        _id: req.params.id,
        userId: req.user!.id,
      }).populate('planId', 'customerName customerEmail frequency totalAmount');

      if (!attempt) {
        sendError(res, 'Payment attempt not found.', 404);
        return;
      }

      sendSuccess(res, 'Payment attempt retrieved successfully.', attempt);
    } catch (error) {
      logger.error('Get attempt error:', error);
      sendError(res, 'Failed to retrieve payment attempt.', 500);
    }
  },

  async exportPayments(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { from, to, status } = req.query;
      const filter: Record<string, unknown> = {
        userId: new Types.ObjectId(req.user!.id),
      };

      if (status) filter.status = status;
      if (from || to) {
        filter.createdAt = {};
        if (from) (filter.createdAt as Record<string, Date>).$gte = new Date(from as string);
        if (to) (filter.createdAt as Record<string, Date>).$lte = new Date(to as string);
      }

      const attempts = await PaymentAttempt.find(filter)
        .populate('planId', 'customerName customerEmail frequency')
        .sort({ createdAt: -1 })
        .lean();

      const csvHeader = 'Reference,Amount,Status,Customer,Email,Attempt,Retries,Gateway Response,Date\n';
      const csvRows = attempts.map(a => {
        const plan = a.planId as unknown as { customerName?: string; customerEmail?: string } | null;
        return [
          a.paystackReference,
          a.amount,
          a.status,
          (plan?.customerName || '').replace(/,/g, ' '),
          plan?.customerEmail || '',
          a.attemptNumber,
          `${a.retryCount}/${a.maxRetries}`,
          (a.gatewayResponse || '').replace(/,/g, ';'),
          new Date(a.createdAt).toISOString(),
        ].join(',');
      }).join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=flowpay-payments-${new Date().toISOString().split('T')[0]}.csv`);
      res.send(csvHeader + csvRows);
    } catch (error) {
      logger.error('Export payments error:', error);
      sendError(res, 'Failed to export payments.', 500);
    }
  },

  async getReconciliationReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { from, to } = req.query;

      const startDate = from ? new Date(from as string) : (() => {
        const d = new Date(); d.setDate(d.getDate() - 30); return d;
      })();
      const endDate = to ? new Date(to as string) : new Date();

      const userObjId = new Types.ObjectId(req.user!.id);

      const [summary, byStatus, planSummary] = await Promise.all([
        PaymentAttempt.aggregate([
          {
            $match: {
              userId: userObjId,
              createdAt: { $gte: startDate, $lte: endDate },
            },
          },
          {
            $group: {
              _id: null,
              totalAttempts: { $sum: 1 },
              totalSuccess: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
              totalFailed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
              totalAbandoned: { $sum: { $cond: [{ $eq: ['$status', 'abandoned'] }, 1, 0] } },
              totalAmountCollected: {
                $sum: { $cond: [{ $eq: ['$status', 'success'] }, '$amount', 0] },
              },
            },
          },
        ]),
        PaymentAttempt.aggregate([
          {
            $match: {
              userId: userObjId,
              createdAt: { $gte: startDate, $lte: endDate },
            },
          },
          { $group: { _id: '$status', count: { $sum: 1 }, totalAmount: { $sum: '$amount' } } },
        ]),
        RepaymentPlan.aggregate([
          { $match: { userId: userObjId } },
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              totalPortfolio: { $sum: '$totalAmount' },
              totalCollected: { $sum: '$amountPaid' },
            },
          },
        ]),
      ]);

      sendSuccess(res, 'Reconciliation report generated.', {
        period: { from: startDate, to: endDate },
        summary: summary[0] || {
          totalAttempts: 0, totalSuccess: 0, totalFailed: 0,
          totalAbandoned: 0, totalAmountCollected: 0,
        },
        byStatus,
        planSummary,
      });
    } catch (error) {
      logger.error('Reconciliation report error:', error);
      sendError(res, 'Failed to generate reconciliation report.', 500);
    }
  },
};
