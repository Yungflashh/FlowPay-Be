import mongoose, { Schema } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { IRepaymentPlan } from '../types';

const RepaymentPlanSchema = new Schema<IRepaymentPlan>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
    },
    customerEmail: {
      type: String,
      required: [true, 'Customer email is required'],
      lowercase: true,
      trim: true,
    },
    customerPhone: {
      type: String,
      required: [true, 'Customer phone is required'],
      trim: true,
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [100, 'Minimum amount is ₦100'],
    },
    amountPaid: { type: Number, default: 0 },
    installmentAmount: {
      type: Number,
      required: [true, 'Installment amount is required'],
    },
    totalInstallments: {
      type: Number,
      required: [true, 'Total installments is required'],
      min: [1, 'Minimum 1 installment'],
    },
    paidInstallments: { type: Number, default: 0 },
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'biweekly', 'monthly'],
      required: [true, 'Frequency is required'],
    },
    status: {
      type: String,
      enum: ['pending_authorization', 'active', 'paused', 'completed', 'failed', 'cancelled'],
      default: 'pending_authorization',
      index: true,
    },
    nextChargeDate: {
      type: Date,
      required: true,
      index: true,
    },
    paystackCustomerCode: { type: String },
    paystackAuthorizationCode: { type: String },
    paystackInitReference: { type: String },
    cardLast4: { type: String },
    cardBrand: { type: String },
    idempotencyKey: {
      type: String,
      unique: true,
      default: () => uuidv4(),
    },
    cancellationReason: { type: String, maxlength: 500 },
    notes: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

RepaymentPlanSchema.index({ userId: 1, status: 1 });
RepaymentPlanSchema.index({ nextChargeDate: 1, status: 1 });

export const RepaymentPlan = mongoose.model<IRepaymentPlan>('RepaymentPlan', RepaymentPlanSchema);
