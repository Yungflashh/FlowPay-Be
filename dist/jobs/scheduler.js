"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startJobs = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const RepaymentPlan_1 = require("../models/RepaymentPlan");
const PaymentAttempt_1 = require("../models/PaymentAttempt");
const queueService_1 = require("../services/queueService");
const logger_1 = require("../utils/logger");
const startJobs = () => {
    // Process scheduled charges every 5 minutes
    node_cron_1.default.schedule('*/5 * * * *', async () => {
        logger_1.logger.info('Running scheduled charge job...');
        try {
            const now = new Date();
            const duePlans = await RepaymentPlan_1.RepaymentPlan.find({
                status: 'active',
                nextChargeDate: { $lte: now },
                paystackAuthorizationCode: { $exists: true, $ne: null },
            }).limit(100);
            logger_1.logger.info(`Found ${duePlans.length} plans due for charge`);
            for (const plan of duePlans) {
                try {
                    await queueService_1.queueService.enqueueCharge(plan._id.toString());
                }
                catch (err) {
                    logger_1.logger.error(`Failed to enqueue charge for plan ${plan._id}: ${err}`);
                }
            }
        }
        catch (err) {
            logger_1.logger.error(`Scheduled charge job error: ${err}`);
        }
    });
    // Process retries every 10 minutes
    node_cron_1.default.schedule('*/10 * * * *', async () => {
        logger_1.logger.info('Running retry processing job...');
        try {
            await queueService_1.queueService.processRetries();
        }
        catch (err) {
            logger_1.logger.error(`Retry job error: ${err}`);
        }
    });
    // Daily reconciliation at 2 AM
    node_cron_1.default.schedule('0 2 * * *', async () => {
        logger_1.logger.info('Running daily reconciliation...');
        try {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            yesterday.setHours(0, 0, 0, 0);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const successAttempts = await PaymentAttempt_1.PaymentAttempt.aggregate([
                { $match: { status: 'success', paidAt: { $gte: yesterday, $lt: today } } },
                { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amount' } } },
            ]);
            const failedAttempts = await PaymentAttempt_1.PaymentAttempt.countDocuments({
                status: { $in: ['failed', 'abandoned'] },
                updatedAt: { $gte: yesterday, $lt: today },
            });
            const stats = successAttempts[0] || { count: 0, total: 0 };
            logger_1.logger.info(`Reconciliation: ${stats.count} successful (₦${stats.total}), ${failedAttempts} failed`);
            // Mark stale processing attempts as failed
            const staleTime = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
            const stale = await PaymentAttempt_1.PaymentAttempt.updateMany({ status: 'processing', updatedAt: { $lt: staleTime } }, { status: 'failed', failureReason: 'Stale processing state - reconciliation cleanup' });
            if (stale.modifiedCount > 0) {
                logger_1.logger.warn(`Reconciliation cleaned ${stale.modifiedCount} stale processing attempts`);
            }
        }
        catch (err) {
            logger_1.logger.error(`Reconciliation job error: ${err}`);
        }
    });
    logger_1.logger.info('All cron jobs started successfully');
};
exports.startJobs = startJobs;
//# sourceMappingURL=scheduler.js.map