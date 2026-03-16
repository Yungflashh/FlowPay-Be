export declare const queueService: {
    enqueueCharge(planId: string): Promise<void>;
    processCharge(attemptId: string): Promise<void>;
    handleSuccess(attemptId: string, planId: string, transactionId: string): Promise<void>;
    handleFailure(attemptId: string, planId: string, reason: string): Promise<void>;
    processRetries(): Promise<void>;
};
//# sourceMappingURL=queueService.d.ts.map