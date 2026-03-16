import { Router } from 'express';
import { query } from 'express-validator';
import { analyticsController } from '../controllers/analyticsController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

router.use(authenticate);

router.get('/overview', analyticsController.getOverview);

router.get(
  '/collection-summary',
  [query('period').optional().isInt({ min: 7, max: 365 }).withMessage('Period must be between 7 and 365 days')],
  validate,
  analyticsController.getCollectionSummary
);

export default router;
