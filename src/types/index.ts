import { Request } from 'express';
import { Document, Types } from 'mongoose';

export interface IUser extends Document {
  _id: Types.ObjectId;
  fullName: string;
  email: string;
  password: string;
  phone: string;
  avatar?: string;
  isVerified: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

export type RepaymentStatus = 'pending_authorization' | 'active' | 'paused' | 'completed' | 'failed' | 'cancelled';
export type AttemptStatus = 'pending' | 'processing' | 'success' | 'failed' | 'abandoned';
export type WebhookEventStatus = 'received' | 'processed' | 'failed' | 'duplicate';

export interface IRepaymentPlan extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalAmount: number;
  amountPaid: number;
  installmentAmount: number;
  totalInstallments: number;
  paidInstallments: number;
  frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly';
  status: RepaymentStatus;
  nextChargeDate: Date;
  paystackCustomerCode?: string;
  paystackAuthorizationCode?: string;
  paystackInitReference?: string;
  cardLast4?: string;
  cardBrand?: string;
  idempotencyKey: string;
  cancellationReason?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPaymentAttempt extends Document {
  _id: Types.ObjectId;
  planId: Types.ObjectId;
  userId: Types.ObjectId;
  attemptNumber: number;
  amount: number;
  status: AttemptStatus;
  paystackReference: string;
  paystackTransactionId?: string;
  idempotencyKey: string;
  failureReason?: string;
  nextRetryAt?: Date;
  retryCount: number;
  maxRetries: number;
  gatewayResponse?: string;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWebhookEvent extends Document {
  _id: Types.ObjectId;
  eventId: string;
  event: string;
  payload: Record<string, unknown>;
  status: WebhookEventStatus;
  processedAt?: Date;
  errorMessage?: string;
  createdAt: Date;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    fullName: string;
  };
}
