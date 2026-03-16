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
export declare const paystackService: {
    initializeTransaction(params: {
        email: string;
        amount: number;
        reference: string;
        metadata?: Record<string, unknown>;
        callback_url?: string;
    }): Promise<PaystackInitializeResponse>;
    chargeAuthorization(params: {
        email: string;
        amount: number;
        authorization_code: string;
        reference: string;
        metadata?: Record<string, unknown>;
    }): Promise<PaystackChargeResponse>;
    verifyTransaction(reference: string): Promise<PaystackVerifyResponse>;
    verifyWebhookSignature(body: string, signature: string): boolean;
    generateReference(prefix?: string): string;
};
export {};
//# sourceMappingURL=paystackService.d.ts.map