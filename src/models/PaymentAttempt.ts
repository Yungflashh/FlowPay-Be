import mongoose, { Schema } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { IPaymentAttempt } from '../types';

const PaymentAttemptSchema = new Schema<IPaymentAttempt>(
  {
    planId: {
      type: Schema.Types.ObjectId,
      ref: 'RepaymentPlan',
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    attemptNumber: { type: Number, required: true },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'success', 'failed', 'abandoned'],
      default: 'pending',
      index: true,
    },
    paystackReference: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    paystackTransactionId: { type: String },
    idempotencyKey: {
      type: String,
      unique: true,
      default: () => uuidv4(),
    },
    failureReason: { type: String },
    nextRetryAt: { type: Date },
    retryCount: { type: Number, default: 0 },
    maxRetries: { type: Number, default: 3 },
    gatewayResponse: { type: String },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

PaymentAttemptSchema.index({ planId: 1, attemptNumber: 1 });
PaymentAttemptSchema.index({ status: 1, nextRetryAt: 1 });

export const PaymentAttempt = mongoose.model<IPaymentAttempt>('PaymentAttempt', PaymentAttemptSchema);
