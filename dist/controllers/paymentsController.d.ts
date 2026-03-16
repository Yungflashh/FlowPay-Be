import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
export declare const paymentsController: {
    getAllAttempts(req: AuthenticatedRequest, res: Response): Promise<void>;
    getAttemptById(req: AuthenticatedRequest, res: Response): Promise<void>;
    getReconciliationReport(req: AuthenticatedRequest, res: Response): Promise<void>;
};
//# sourceMappingURL=paymentsController.d.ts.map