import cron from 'node-cron';
import { RepaymentPlan } from '../models/RepaymentPlan';
import { PaymentAttempt } from '../models/PaymentAttempt';
import { queueService } from '../services/queueService';
import { logger } from '../utils/logger';

export const startJobs = (): void => {
  // Process scheduled charges every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    logger.info('Running scheduled charge job...');
    try {
      const now = new Date();
      const duePlans = await RepaymentPlan.find({
        status: 'active',
        nextChargeDate: { $lte: now },
        paystackAuthorizationCode: { $exists: true, $ne: null },
      }).limit(100);

      logger.info(`Found ${duePlans.length} plans due for charge`);

      for (const plan of duePlans) {
        try {
          await queueService.enqueueCharge(plan._id.toString());
        } catch (err) {
          logger.error(`Failed to enqueue charge for plan ${plan._id}: ${err}`);
        }
      }
    } catch (err) {
      logger.error(`Scheduled charge job error: ${err}`);
    }
  });

  // Process retries every 10 minutes
  cron.schedule('*/10 * * * *', async () => {
    logger.info('Running retry processing job...');
    try {
      await queueService.processRetries();
    } catch (err) {
      logger.error(`Retry job error: ${err}`);
    }
  });

  // Daily reconciliation at 2 AM
  cron.schedule('0 2 * * *', async () => {
    logger.info('Running daily reconciliation...');
    try {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const successAttempts = await PaymentAttempt.aggregate([
        { $match: { status: 'success', paidAt: { $gte: yesterday, $lt: today } } },
        { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amount' } } },
      ]);

      const failedAttempts = await PaymentAttempt.countDocuments({
        status: { $in: ['failed', 'abandoned'] },
        updatedAt: { $gte: yesterday, $lt: today },
      });

      const stats = successAttempts[0] || { count: 0, total: 0 };
      logger.info(`Reconciliation: ${stats.count} successful (₦${stats.total}), ${failedAttempts} failed`);

      // Mark stale processing attempts as failed
      const staleTime = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
      const stale = await PaymentAttempt.updateMany(
        { status: 'processing', updatedAt: { $lt: staleTime } },
        { status: 'failed', failureReason: 'Stale processing state - reconciliation cleanup' }
      );

      if (stale.modifiedCount > 0) {
        logger.warn(`Reconciliation cleaned ${stale.modifiedCount} stale processing attempts`);
      }
    } catch (err) {
      logger.error(`Reconciliation job error: ${err}`);
    }
  });

  logger.info('All cron jobs started successfully');
};
