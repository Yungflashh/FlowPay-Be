"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const webhookController_1 = require("../controllers/webhookController");
const router = (0, express_1.Router)();
// POST /api/webhooks/paystack
// Note: Raw body needed for signature verification — handled in server.ts
router.post('/paystack', webhookController_1.webhookController.handlePaystackWebhook);
exports.default = router;
//# sourceMappingURL=webhooks.js.map