import crypto from 'crypto';
import { logger } from '../utils/logger';

interface PaystackChargeResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    domain: string;
    status: string;
    reference: string;
    amount: number;
    message: string | null;
    gateway_response: string;
    paid_at: string;
    created_at: string;
    channel: string;
    currency: string;
    authorization: {
      authorization_code: string;
      bin: string;
      last4: string;
      exp_month: string;
      exp_year: string;
      channel: string;
      card_type: string;
      bank: string;
      country_code: string;
      brand: string;
      reusable: boolean;
      signature: string;
    };
    customer: {
      id: number;
      first_name: string;
      last_name: string;
      email: string;
      customer_code: string;
      phone: string;
    };
  };
}

interface PaystackInitializeResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

interface PaystackVerifyResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    status: string;
    reference: string;
    amount: number;
    gateway_response: string;
    paid_at: string;
    channel: string;
    authorization: {
      authorization_code: string;
      last4: string;
      brand: string;
    };
    customer: {
      email: string;
      customer_code: string;
    };
  };
}

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

const getHeaders = () => ({
  Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
  'Content-Type': 'application/json',
});

export const paystackService = {
  async initializeTransaction(params: {
    email: string;
    amount: number;
    reference: string;
    metadata?: Record<string, unknown>;
    callback_url?: string;
  }): Promise<PaystackInitializeResponse> {
    const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        ...params,
        amount: params.amount * 100, // Convert to kobo
      }),
    });

    if (!response.ok) {
      const errorData = await response.json() as { message?: string };
      throw new Error(`Paystack initialize failed: ${errorData.message || 'Unknown error'}`);
    }

    return response.json() as Promise<PaystackInitializeResponse>;
  },

  async chargeAuthorization(params: {
    email: string;
    amount: number;
    authorization_code: string;
    reference: string;
    metadata?: Record<string, unknown>;
  }): Promise<PaystackChargeResponse> {
    const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/charge_authorization`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        ...params,
        amount: params.amount * 100,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json() as { message?: string };
      throw new Error(`Paystack charge failed: ${errorData.message || 'Unknown error'}`);
    }

    return response.json() as Promise<PaystackChargeResponse>;
  },

  async verifyTransaction(reference: string): Promise<PaystackVerifyResponse> {
    const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/verify/${reference}`, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!response.ok) {
      const errorData = await response.json() as { message?: string };
      throw new Error(`Paystack verify failed: ${errorData.message || 'Unknown error'}`);
    }

    return response.json() as Promise<PaystackVerifyResponse>;
  },

  verifyWebhookSignature(body: string, signature: string): boolean {
    const secret = process.env.PAYSTACK_SECRET_KEY || '';
    const hash = crypto.createHmac('sha512', secret).update(body).digest('hex');
    const isValid = hash === signature;
    if (!isValid) {
      logger.warn('Invalid webhook signature detected');
    }
    return isValid;
  },

  generateReference(prefix = 'FP'): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `${prefix}_${timestamp}_${random}`;
  },
};
