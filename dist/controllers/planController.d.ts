import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
export declare const planController: {
    createPlan(req: AuthenticatedRequest, res: Response): Promise<void>;
    authorizePlan(req: AuthenticatedRequest, res: Response): Promise<void>;
    getPlans(req: AuthenticatedRequest, res: Response): Promise<void>;
    getPlanById(req: AuthenticatedRequest, res: Response): Promise<void>;
    pausePlan(req: AuthenticatedRequest, res: Response): Promise<void>;
    resumePlan(req: AuthenticatedRequest, res: Response): Promise<void>;
    cancelPlan(req: AuthenticatedRequest, res: Response): Promise<void>;
    getDashboardStats(req: AuthenticatedRequest, res: Response): Promise<void>;
};
//# sourceMappingURL=planController.d.ts.map