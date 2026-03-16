import { Request, Response } from 'express';
import { paystackService } from '../services/paystackService';
import { WebhookEvent } from '../models/WebhookEvent';
import { PaymentAttempt } from '../models/PaymentAttempt';
import { RepaymentPlan } from '../models/RepaymentPlan';
import { sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import crypto from 'crypto';

interface PaystackWebhookPayload {
  event: string;
  data: {
    id: number;
    status: string;
    reference: string;
    amount: number;
    gateway_response: string;
    paid_at: string;
    metadata?: {
      planId?: string;
      attemptId?: string;
      userId?: string;
      installmentNumber?: number;
    };
    authorization?: {
      authorization_code: string;
      last4: string;
      brand: string;
    };
    customer?: {
      email: string;
      customer_code: string;
    };
  };
}

export const webhookController = {
  async handlePaystackWebhook(req: Request, res: Response): Promise<void> {
    try {
      const signature = req.headers['x-paystack-signature'] as string;
      const rawBody = JSON.stringify(req.body);

      if (!signature) {
        logger.warn('Webhook received without signature header');
        res.status(400).json({ success: false, message: 'Missing signature' });
        return;
      }

      const isValid = paystackService.verifyWebhookSignature(rawBody, signature);
      if (!isValid) {
        logger.warn('Invalid webhook signature - potential replay attack');
        res.status(401).json({ success: false, message: 'Invalid signature' });
        return;
      }

      const payload = req.body as PaystackWebhookPayload;
      const eventId = crypto
        .createHash('sha256')
        .update(`${payload.event}_${payload.data.reference}_${payload.data.id}`)
        .digest('hex');

      // Idempotency check — prevent duplicate processing
      const existingEvent = await WebhookEvent.findOne({ eventId });
      if (existingEvent) {
        logger.info(`Duplicate webhook event ignored: ${eventId}`);
        res.status(200).json({ success: true, message: 'Event already processed' });
        return;
      }

      // Save event to DB immediately before processing
      const webhookEvent = await WebhookEvent.create({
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
          await webhookController.processEvent(webhookEvent._id.toString(), payload);
        } catch (err) {
          logger.error(`Async webhook processing error: ${err}`);
        }
      });
    } catch (error) {
      logger.error('Webhook handler error:', error);
      if (!res.headersSent) {
        sendError(res, 'Webhook processing failed.', 500);
      }
    }
  },

  async processEvent(webhookEventId: string, payload: PaystackWebhookPayload): Promise<void> {
    try {
      switch (payload.event) {
        case 'charge.success':
          await webhookController.handleChargeSuccess(payload);
          break;
        case 'charge.failed':
          await webhookController.handleChargeFailed(payload);
          break;
        case 'transfer.success':
          logger.info(`Transfer success: ${payload.data.reference}`);
          break;
        default:
          logger.info(`Unhandled webhook event: ${payload.event}`);
      }

      await WebhookEvent.findByIdAndUpdate(webhookEventId, {
        status: 'processed',
        processedAt: new Date(),
      });
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error';
      await WebhookEvent.findByIdAndUpdate(webhookEventId, {
        status: 'failed',
        errorMessage: errMsg,
      });
      logger.error(`Webhook event processing failed: ${errMsg}`);
    }
  },

  async handleChargeSuccess(payload: PaystackWebhookPayload): Promise<void> {
    const { reference, id, authorization, customer } = payload.data;

    const attempt = await PaymentAttempt.findOne({ paystackReference: reference });

    if (!attempt) {
      logger.warn(`No payment attempt found for reference: ${reference}`);
      return;
    }

    if (attempt.status === 'success') {
      logger.info(`Charge already marked success for reference: ${reference}`);
      return;
    }

    await PaymentAttempt.findByIdAndUpdate(attempt._id, {
      status: 'success',
      paystackTransactionId: id.toString(),
      gatewayResponse: 'success',
      paidAt: new Date(),
    });

    const plan = await RepaymentPlan.findById(attempt.planId);
    if (!plan) return;

    const newPaidInstallments = plan.paidInstallments + 1;
    const newAmountPaid = plan.amountPaid + attempt.amount;
    const isCompleted = newPaidInstallments >= plan.totalInstallments;

    const updates: Record<string, unknown> = {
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
        case 'daily': nextDate.setDate(nextDate.getDate() + 1); break;
        case 'weekly': nextDate.setDate(nextDate.getDate() + 7); break;
        case 'biweekly': nextDate.setDate(nextDate.getDate() + 14); break;
        case 'monthly': nextDate.setMonth(nextDate.getMonth() + 1); break;
      }
      updates.nextChargeDate = nextDate;
    }

    await RepaymentPlan.findByIdAndUpdate(plan._id, updates);

    logger.info(`Webhook charge.success processed: Plan ${plan._id}, installment ${newPaidInstallments}/${plan.totalInstallments}`);
  },

  async handleChargeFailed(payload: PaystackWebhookPayload): Promise<void> {
    const { reference, gateway_response } = payload.data;

    const attempt = await PaymentAttempt.findOne({ paystackReference: reference });
    if (!attempt) {
      logger.warn(`No payment attempt found for failed charge: ${reference}`);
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

      await PaymentAttempt.findByIdAndUpdate(attempt._id, {
        status: 'failed',
        failureReason: gateway_response,
        retryCount: newRetryCount,
        nextRetryAt,
        gatewayResponse: gateway_response,
      });
    } else {
      await PaymentAttempt.findByIdAndUpdate(attempt._id, {
        status: 'abandoned',
        failureReason: gateway_response,
        retryCount: newRetryCount,
        gatewayResponse: gateway_response,
      });

      await RepaymentPlan.findByIdAndUpdate(attempt.planId, { status: 'failed' });
    }

    logger.warn(`Webhook charge.failed processed: ref ${reference}, retry ${newRetryCount}`);
  },
};
