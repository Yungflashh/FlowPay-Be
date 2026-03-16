import { Router } from 'express';
import { param, query } from 'express-validator';
import { paymentsController } from '../controllers/paymentsController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

router.use(authenticate);

// GET /api/payments - All payment attempts for business
router.get(
  '/',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('status').optional().isIn(['pending', 'processing', 'success', 'failed', 'abandoned']),
  ],
  validate,
  paymentsController.getAllAttempts
);

// GET /api/payments/export - Export payments as CSV
router.get(
  '/export',
  [
    query('from').optional().isISO8601().withMessage('from must be a valid date'),
    query('to').optional().isISO8601().withMessage('to must be a valid date'),
    query('status').optional().isIn(['pending', 'processing', 'success', 'failed', 'abandoned']),
  ],
  validate,
  paymentsController.exportPayments
);

// GET /api/payments/reconciliation - Reconciliation report
router.get(
  '/reconciliation',
  [
    query('from').optional().isISO8601().withMessage('from must be a valid date'),
    query('to').optional().isISO8601().withMessage('to must be a valid date'),
  ],
  validate,
  paymentsController.getReconciliationReport
);

// GET /api/payments/:id - Single attempt
router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid attempt ID')],
  validate,
  paymentsController.getAttemptById
);

export default router;
