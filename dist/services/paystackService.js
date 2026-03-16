"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.paystackService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const logger_1 = require("../utils/logger");
const PAYSTACK_BASE_URL = 'https://api.paystack.co';
const getHeaders = () => ({
    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
    'Content-Type': 'application/json',
});
exports.paystackService = {
    async initializeTransaction(params) {
        const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/initialize`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({
                ...params,
                amount: params.amount * 100, // Convert to kobo
            }),
        });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Paystack initialize failed: ${errorData.message || 'Unknown error'}`);
        }
        return response.json();
    },
    async chargeAuthorization(params) {
        const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/charge_authorization`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify({
                ...params,
                amount: params.amount * 100,
            }),
        });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Paystack charge failed: ${errorData.message || 'Unknown error'}`);
        }
        return response.json();
    },
    async verifyTransaction(reference) {
        const response = await fetch(`${PAYSTACK_BASE_URL}/transaction/verify/${reference}`, {
            method: 'GET',
            headers: getHeaders(),
        });
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Paystack verify failed: ${errorData.message || 'Unknown error'}`);
        }
        return response.json();
    },
    verifyWebhookSignature(body, signature) {
        const secret = process.env.PAYSTACK_SECRET_KEY || '';
        const hash = crypto_1.default.createHmac('sha512', secret).update(body).digest('hex');
        const isValid = hash === signature;
        if (!isValid) {
            logger_1.logger.warn('Invalid webhook signature detected');
        }
        return isValid;
    },
    generateReference(prefix = 'FP') {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 8).toUpperCase();
        return `${prefix}_${timestamp}_${random}`;
    },
};
//# sourceMappingURL=paystackService.js.map