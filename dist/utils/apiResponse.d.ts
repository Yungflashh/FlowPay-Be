import { Response } from 'express';
export interface ApiResponse<T = unknown> {
    success: boolean;
    message: string;
    data?: T;
    error?: string;
    meta?: Record<string, unknown>;
}
export declare const sendSuccess: <T>(res: Response, message: string, data?: T, statusCode?: number, meta?: Record<string, unknown>) => Response;
export declare const sendError: (res: Response, message: string, statusCode?: number, error?: string) => Response;
export declare const sendValidationError: (res: Response, errors: Record<string, string>[]) => Response;
//# sourceMappingURL=apiResponse.d.ts.map