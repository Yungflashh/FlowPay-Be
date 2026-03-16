import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { planController } from '../controllers/planController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

// All plan routes require authentication
router.use(authenticate);

// GET /api/plans - List all plans
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('status').optional().isIn(['pending_authorization', 'active', 'paused', 'completed', 'failed', 'cancelled']),
  ],
  validate,
  planController.getPlans
);

// GET /api/plans/dashboard - Dashboard stats
router.get('/dashboard', planController.getDashboardStats);

// GET /api/plans/:id - Get plan by ID
router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid plan ID')],
  validate,
  planController.getPlanById
);

// POST /api/plans - Create a new plan
router.post(
  '/',
  [
    body('customerName').trim().notEmpty().withMessage('Customer name is required'),
    body('customerEmail').isEmail().withMessage('Valid customer email is required'),
    body('customerPhone').trim().notEmpty().withMessage('Customer phone is required'),
    body('totalAmount').isFloat({ min: 100 }).withMessage('Total amount must be at least ₦100'),
    body('installmentAmount').isFloat({ min: 1 }).withMessage('Installment amount is required'),
    body('totalInstallments').isInt({ min: 1 }).withMessage('Total installments must be at least 1'),
    body('frequency').isIn(['daily', 'weekly', 'biweekly', 'monthly']).withMessage('Invalid frequency'),
    body('notes').optional().isLength({ max: 500 }),
  ],
  validate,
  planController.createPlan
);

// POST /api/plans/authorize - Authorize a plan after Paystack callback
router.post(
  '/authorize',
  [
    body('planId').isMongoId().withMessage('Invalid plan ID'),
    body('reference').notEmpty().withMessage('Transaction reference is required'),
  ],
  validate,
  planController.authorizePlan
);

// PATCH /api/plans/:id/pause
router.patch(
  '/:id/pause',
  [param('id').isMongoId().withMessage('Invalid plan ID')],
  validate,
  planController.pausePlan
);

// PATCH /api/plans/:id/resume
router.patch(
  '/:id/resume',
  [param('id').isMongoId().withMessage('Invalid plan ID')],
  validate,
  planController.resumePlan
);

// PATCH /api/plans/:id/cancel
router.patch(
  '/:id/cancel',
  [
    param('id').isMongoId().withMessage('Invalid plan ID'),
    body('reason').optional().isLength({ max: 500 }),
  ],
  validate,
  planController.cancelPlan
);

export default router;
