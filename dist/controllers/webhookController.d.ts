import { Request, Response } from 'express';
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
            businessId?: string;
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
export declare const webhookController: {
    handlePaystackWebhook(req: Request, res: Response): Promise<void>;
    processEvent(webhookEventId: string, payload: PaystackWebhookPayload): Promise<void>;
    handleChargeSuccess(payload: PaystackWebhookPayload): Promise<void>;
    handleChargeFailed(payload: PaystackWebhookPayload): Promise<void>;
};
export {};
//# sourceMappingURL=webhookController.d.ts.map