"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.webhookController = void 0;
const paystackService_1 = require("../services/paystackService");
const WebhookEvent_1 = require("../models/WebhookEvent");
const PaymentAttempt_1 = require("../models/PaymentAttempt");
const RepaymentPlan_1 = require("../models/RepaymentPlan");
const apiResponse_1 = require("../utils/apiResponse");
const logger_1 = require("../utils/logger");
const crypto_1 = __importDefault(require("crypto"));
exports.webhookController = {
    async handlePaystackWebhook(req, res) {
        try {
            const signature = req.headers['x-paystack-signature'];
            const rawBody = JSON.stringify(req.body);
            if (!signature) {
                logger_1.logger.warn('Webhook received without signature header');
                res.status(400).json({ success: false, message: 'Missing signature' });
                return;
            }
            const isValid = paystackService_1.paystackService.verifyWebhookSignature(rawBody, signature);
            if (!isValid) {
                logger_1.logger.warn('Invalid webhook signature - potential replay attack');
                res.status(401).json({ success: false, message: 'Invalid signature' });
                return;
            }
            const payload = req.body;
            const eventId = crypto_1.default
                .createHash('sha256')
                .update(`${payload.event}_${payload.data.reference}_${payload.data.id}`)
                .digest('hex');
            // Idempotency check — prevent duplicate processing
            const existingEvent = await WebhookEvent_1.WebhookEvent.findOne({ eventId });
            if (existingEvent) {
                logger_1.logger.info(`Duplicate webhook event ignored: ${eventId}`);
                res.status(200).json({ success: true, message: 'Event already processed' });
                return;
            }
            // Save event to DB immediately before processing
            const webhookEvent = await WebhookEvent_1.WebhookEvent.create({
                eventId,
                event: payload.event,
                payload: payload.data,
                status: 'received',
            });
            // Acknowledge Paystack immediately
            res.status(200).json({ success: true, message: 'Webhook received' });
            // Process asynchronously after response sent
            setImmediate(async () => {
                try {
                    await exports.webhookController.processEvent(webhookEvent._id.toString(), payload);
                }
                catch (err) {
                    logger_1.logger.error(`Async webhook processing error: ${err}`);
                }
            });
        }
        catch (error) {
            logger_1.logger.error('Webhook handler error:', error);
            if (!res.headersSent) {
                (0, apiResponse_1.sendError)(res, 'Webhook processing failed.', 500);
            }
        }
    },
    async processEvent(webhookEventId, payload) {
        try {
            switch (payload.event) {
                case 'charge.success':
                    await exports.webhookController.handleChargeSuccess(payload);
                    break;
                case 'charge.failed':
                    await exports.webhookController.handleChargeFailed(payload);
                    break;
                case 'transfer.success':
                    logger_1.logger.info(`Transfer success: ${payload.data.reference}`);
                    break;
                default:
                    logger_1.logger.info(`Unhandled webhook event: ${payload.event}`);
            }
            await WebhookEvent_1.WebhookEvent.findByIdAndUpdate(webhookEventId, {
                status: 'processed',
                processedAt: new Date(),
            });
        }
        catch (error) {
            const errMsg = error instanceof Error ? error.message : 'Unknown error';
            await WebhookEvent_1.WebhookEvent.findByIdAndUpdate(webhookEventId, {
                status: 'failed',
                errorMessage: errMsg,
            });
            logger_1.logger.error(`Webhook event processing failed: ${errMsg}`);
        }
    },
    async handleChargeSuccess(payload) {
        const { reference, id, metadata, authorization, customer } = payload.data;
        const attempt = await PaymentAttempt_1.PaymentAttempt.findOne({ paystackReference: reference });
        if (!attempt) {
            logger_1.logger.warn(`No payment attempt found for reference: ${reference}`);
            return;
        }
        if (attempt.status === 'success') {
            logger_1.logger.info(`Charge already marked success for reference: ${reference}`);
            return;
        }
        await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attempt._id, {
            status: 'success',
            paystackTransactionId: id.toString(),
            gatewayResponse: 'success',
            paidAt: new Date(),
        });
        const plan = await RepaymentPlan_1.RepaymentPlan.findById(attempt.planId);
        if (!plan)
            return;
        const newPaidInstallments = plan.paidInstallments + 1;
        const newAmountPaid = plan.amountPaid + attempt.amount;
        const isCompleted = newPaidInstallments >= plan.totalInstallments;
        const updates = {
            paidInstallments: newPaidInstallments,
            amountPaid: newAmountPaid,
            status: isCompleted ? 'completed' : 'active',
        };
        if (authorization && !plan.paystackAuthorizationCode) {
            updates.paystackAuthorizationCode = authorization.authorization_code;
            updates.cardLast4 = authorization.last4;
            updates.cardBrand = authorization.brand;
        }
        if (customer && !plan.paystackCustomerCode) {
            updates.paystackCustomerCode = customer.customer_code;
        }
        if (!isCompleted) {
            const nextDate = new Date();
            switch (plan.frequency) {
                case 'daily':
                    nextDate.setDate(nextDate.getDate() + 1);
                    break;
                case 'weekly':
                    nextDate.setDate(nextDate.getDate() + 7);
                    break;
                case 'biweekly':
                    nextDate.setDate(nextDate.getDate() + 14);
                    break;
                case 'monthly':
                    nextDate.setMonth(nextDate.getMonth() + 1);
                    break;
            }
            updates.nextChargeDate = nextDate;
        }
        await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(plan._id, updates);
        logger_1.logger.info(`Webhook charge.success processed: Plan ${plan._id}, installment ${newPaidInstallments}/${plan.totalInstallments}`);
    },
    async handleChargeFailed(payload) {
        const { reference, gateway_response } = payload.data;
        const attempt = await PaymentAttempt_1.PaymentAttempt.findOne({ paystackReference: reference });
        if (!attempt) {
            logger_1.logger.warn(`No payment attempt found for failed charge: ${reference}`);
            return;
        }
        if (['abandoned', 'success'].includes(attempt.status)) {
            return;
        }
        const newRetryCount = attempt.retryCount + 1;
        const RETRY_DELAYS = [5 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000];
        if (newRetryCount < attempt.maxRetries) {
            const delay = RETRY_DELAYS[newRetryCount - 1] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
            const nextRetryAt = new Date(Date.now() + delay);
            await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attempt._id, {
                status: 'failed',
                failureReason: gateway_response,
                retryCount: newRetryCount,
                nextRetryAt,
                gatewayResponse: gateway_response,
            });
        }
        else {
            await PaymentAttempt_1.PaymentAttempt.findByIdAndUpdate(attempt._id, {
                status: 'abandoned',
                failureReason: gateway_response,
                retryCount: newRetryCount,
                gatewayResponse: gateway_response,
            });
            await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(attempt.planId, { status: 'failed' });
        }
        logger_1.logger.warn(`Webhook charge.failed processed: ref ${reference}, retry ${newRetryCount}`);
    },
};
//# sourceMappingURL=webhookController.js.map