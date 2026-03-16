import { Router } from 'express';
import { webhookController } from '../controllers/webhookController';

const router = Router();

// POST /api/webhooks/paystack
// Note: Raw body needed for signature verification — handled in server.ts
router.post('/paystack', webhookController.handlePaystackWebhook);

export default router;
