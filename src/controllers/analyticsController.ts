import { Response } from 'express';
import { RepaymentPlan } from '../models/RepaymentPlan';
import { PaymentAttempt } from '../models/PaymentAttempt';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { AuthenticatedRequest } from '../types';
import { Types } from 'mongoose';

export const analyticsController = {
  async getOverview(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = new Types.ObjectId(req.user!.id);
      const now = new Date();
      const thirtyDaysAgo = new Date(now);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const sixtyDaysAgo = new Date(now);
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

      const [
        currentPeriodPayments,
        previousPeriodPayments,
        plansByStatus,
        monthlyTrend,
        recentFailures,
        topCustomers,
      ] = await Promise.all([
        PaymentAttempt.aggregate([
          { $match: { userId, createdAt: { $gte: thirtyDaysAgo }, status: 'success' } },
          { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]),
        PaymentAttempt.aggregate([
          { $match: { userId, createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo }, status: 'success' } },
          { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]),
        RepaymentPlan.aggregate([
          { $match: { userId } },
          { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$totalAmount' } } },
        ]),
        PaymentAttempt.aggregate([
          { $match: { userId, createdAt: { $gte: thirtyDaysAgo } } },
          {
            $group: {
              _id: {
                date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                status: '$status',
              },
              amount: { $sum: '$amount' },
              count: { $sum: 1 },
            },
          },
          { $sort: { '_id.date': 1 } },
        ]),
        PaymentAttempt.find({ userId, status: { $in: ['failed', 'abandoned'] } })
          .populate('planId', 'customerName customerEmail')
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        RepaymentPlan.aggregate([
          { $match: { userId } },
          {
            $group: {
              _id: '$customerEmail',
              customerName: { $first: '$customerName' },
              totalPaid: { $sum: '$amountPaid' },
              totalOwed: { $sum: '$totalAmount' },
              planCount: { $sum: 1 },
            },
          },
          { $sort: { totalPaid: -1 } },
          { $limit: 10 },
        ]),
      ]);

      const current = currentPeriodPayments[0] || { total: 0, count: 0 };
      const previous = previousPeriodPayments[0] || { total: 0, count: 0 };
      const revenueChange = previous.total > 0
        ? Math.round(((current.total - previous.total) / previous.total) * 100)
        : current.total > 0 ? 100 : 0;

      const trendMap: Record<string, { date: string; collected: number; failed: number; total: number }> = {};
      for (let d = new Date(thirtyDaysAgo); d <= now; d.setDate(d.getDate() + 1)) {
        const key = d.toISOString().split('T')[0];
        trendMap[key] = { date: key, collected: 0, failed: 0, total: 0 };
      }
      for (const item of monthlyTrend) {
        const key = item._id.date;
        if (trendMap[key]) {
          if (item._id.status === 'success') trendMap[key].collected = item.amount;
          if (item._id.status === 'failed') trendMap[key].failed = item.amount;
          trendMap[key].total += item.count;
        }
      }

      sendSuccess(res, 'Analytics retrieved.', {
        revenue: {
          current: current.total,
          previous: previous.total,
          change: revenueChange,
          transactionCount: current.count,
        },
        plansByStatus,
        dailyTrend: Object.values(trendMap),
        recentFailures,
        topCustomers,
      });
    } catch (error) {
      logger.error('Analytics overview error:', error);
      sendError(res, 'Failed to retrieve analytics.', 500);
    }
  },

  async getCollectionSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = new Types.ObjectId(req.user!.id);
      const { period = '30' } = req.query;
      const days = parseInt(period as string, 10) || 30;
      const since = new Date();
      since.setDate(since.getDate() - days);

      const [successRate, byFrequency, avgCollectionTime] = await Promise.all([
        PaymentAttempt.aggregate([
          { $match: { userId, createdAt: { $gte: since } } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              successful: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
              failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
              abandoned: { $sum: { $cond: [{ $eq: ['$status', 'abandoned'] }, 1, 0] } },
              totalAmount: { $sum: '$amount' },
              collectedAmount: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, '$amount', 0] } },
            },
          },
        ]),
        RepaymentPlan.aggregate([
          { $match: { userId } },
          {
            $group: {
              _id: '$frequency',
              count: { $sum: 1 },
              totalAmount: { $sum: '$totalAmount' },
              collected: { $sum: '$amountPaid' },
            },
          },
        ]),
        PaymentAttempt.aggregate([
          { $match: { userId, status: 'success', paidAt: { $exists: true } } },
          { $group: { _id: null, avgRetries: { $avg: '$retryCount' } } },
        ]),
      ]);

      sendSuccess(res, 'Collection summary retrieved.', {
        period: days,
        successRate: successRate[0] || { total: 0, successful: 0, failed: 0, abandoned: 0, totalAmount: 0, collectedAmount: 0 },
        byFrequency,
        avgRetries: avgCollectionTime[0]?.avgRetries || 0,
      });
    } catch (error) {
      logger.error('Collection summary error:', error);
      sendError(res, 'Failed to retrieve collection summary.', 500);
    }
  },
};
