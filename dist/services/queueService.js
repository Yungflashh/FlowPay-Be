"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.queueService = void 0;
const RepaymentPlan_1 = require("../models/RepaymentPlan");
const PaymentAttempt_1 = require("../models/PaymentAttempt");
const paystackService_1 = require("./paystackService");
const logger_1 = require("../utils/logger");
const mongoose_1 = require("mongoose");
const RETRY_DELAYS = [5 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000]; // 5min, 30min, 2hr
const MAX_RETRIES = 3;
exports.queueService = {
    async enqueueCharge(planId) {
        const plan = await RepaymentPlan_1.RepaymentPlan.findById(planId);
        if (!plan)
            throw new Error(`Plan ${planId} not found`);
        if (plan.status !== 'active') {
            logger_1.logger.info(`Plan ${planId} is not active, skipping charge`);
            return;
        }
        if (!plan.paystackAuthorizationCode) {
            logger_1.logger.warn(`Plan ${planId} has no authorization code`);
            return;
        }
        const idempotencyKey = `charge_${planId}_installment_${plan.paidInstallments + 1}`;
        const existing = await PaymentAttempt_1.PaymentAttempt.findOne({ idempotencyKey });
        if (existing) {
            logger_1.logger.warn(`Duplicate charge attempt blocked for plan ${planId}, key: ${idempotencyKey}`);
            return;
        }
        const reference = paystackService_1.paystackService.generateReference('FP');
        const attempt = await PaymentAttempt_1.PaymentAttempt.create({
            planId: new mongoose_1.Types.ObjectId(planId),
            businessId: plan.businessId,
            attemptNumber: plan.paidInstallments + 1,
            amount: plan.installmentAmount,
            status: 'pending',
            paystackReference: reference,
            idempotencyKey,
            retryCount: 0,
            maxRetries: MAX_RETRIES,
        });
        await this.processCharge(attempt._id.toString());
    },
    async processCharge(attemptId) {
        const attempt = await PaymentAttempt_1.PaymentAttempt.findById(attemptId);
        if (!attempt)
            return;
        const plan = await RepaymentPlan_1.RepaymentPlan.findById(attempt.planId);
        if (!plan || plan.status !== 'active') {
            await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attemptId, { status: 'abandoned', failureReason: 'Plan not active' });
            return;
        }
        try {
            await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attemptId, { status: 'processing' });
            const response = await paystackService_1.paystackService.chargeAuthorization({
                email: plan.customerEmail,
                amount: attempt.amount,
                authorization_code: plan.paystackAuthorizationCode,
                reference: attempt.paystackReference,
                metadata: {
                    planId: plan._id.toString(),
                    attemptId: attempt._id.toString(),
                    installmentNumber: attempt.attemptNumber,
                    businessId: plan.businessId.toString(),
                },
            });
            if (response.data.status === 'success') {
                await this.handleSuccess(attempt._id.toString(), plan._id.toString(), response.data.id.toString());
            }
            else {
                await this.handleFailure(attempt._id.toString(), plan._id.toString(), response.data.gateway_response || 'Payment declined');
            }
        }
        catch (error) {
            const errMsg = error instanceof Error ? error.message : 'Unknown error';
            logger_1.logger.error(`Charge processing error for attempt ${attemptId}: ${errMsg}`);
            await this.handleFailure(attempt._id.toString(), plan._id.toString(), errMsg);
        }
    },
    async handleSuccess(attemptId, planId, transactionId) {
        const attempt = await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attemptId, { status: 'success', paidAt: new Date(), paystackTransactionId: transactionId, gatewayResponse: 'success' }, { new: true });
        if (!attempt)
            return;
        const plan = await RepaymentPlan_1.RepaymentPlan.findById(planId);
        if (!plan)
            return;
        const newPaidInstallments = plan.paidInstallments + 1;
        const newAmountPaid = plan.amountPaid + attempt.amount;
        const isCompleted = newPaidInstallments >= plan.totalInstallments;
        const nextChargeDate = isCompleted ? plan.nextChargeDate : calculateNextCharge(plan.frequency);
        await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(planId, {
            paidInstallments: newPaidInstallments,
            amountPaid: newAmountPaid,
            status: isCompleted ? 'completed' : 'active',
            nextChargeDate,
        });
        logger_1.logger.info(`Payment success: Plan ${planId}, Installment ${newPaidInstallments}/${plan.totalInstallments}`);
    },
    async handleFailure(attemptId, planId, reason) {
        const attempt = await PaymentAttempt_1.PaymentAttempt.findById(attemptId);
        if (!attempt)
            return;
        const newRetryCount = attempt.retryCount + 1;
        if (newRetryCount < MAX_RETRIES) {
            const delay = RETRY_DELAYS[newRetryCount - 1] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
            const nextRetryAt = new Date(Date.now() + delay);
            await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attemptId, {
                status: 'failed',
                failureReason: reason,
                retryCount: newRetryCount,
                nextRetryAt,
                gatewayResponse: reason,
            });
            logger_1.logger.warn(`Payment failed for plan ${planId}. Retry ${newRetryCount}/${MAX_RETRIES} scheduled at ${nextRetryAt}`);
        }
        else {
            await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attemptId, {
                status: 'abandoned',
                failureReason: reason,
                retryCount: newRetryCount,
                gatewayResponse: reason,
            });
            await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(planId, { status: 'failed' });
            logger_1.logger.error(`Plan ${planId} marked as failed after ${MAX_RETRIES} retries`);
        }
    },
    async processRetries() {
        const now = new Date();
        const pendingRetries = await PaymentAttempt_1.PaymentAttempt.find({
            status: 'failed',
            nextRetryAt: { $lte: now },
            retryCount: { $lt: MAX_RETRIES },
        }).limit(50);
        logger_1.logger.info(`Processing ${pendingRetries.length} pending retries`);
        for (const attempt of pendingRetries) {
            try {
                const newReference = paystackService_1.paystackService.generateReference('FP_RETRY');
                await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attempt._id, {
                    paystackReference: newReference,
                    status: 'pending',
                });
                await this.processCharge(attempt._id.toString());
            }
            catch (error) {
                logger_1.logger.error(`Retry processing error for attempt ${attempt._id}: ${error}`);
            }
        }
    },
};
function calculateNextCharge(frequency) {
    const next = new Date();
    switch (frequency) {
        case 'daily':
            next.setDate(next.getDate() + 1);
            break;
        case 'weekly':
            next.setDate(next.getDate() + 7);
            break;
        case 'biweekly':
            next.setDate(next.getDate() + 14);
            break;
        case 'monthly':
            next.setMonth(next.getMonth() + 1);
            break;
    }
    return next;
}
//# sourceMappingURL=queueService.js.map