"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const paymentsController_1 = require("../controllers/paymentsController");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const router = (0, express_1.Router)();
router.use(auth_1.authenticate);
// GET /api/payments - All payment attempts for business
router.get('/', [
    (0, express_validator_1.query)('page').optional().isInt({ min: 1 }),
    (0, express_validator_1.query)('limit').optional().isInt({ min: 1, max: 100 }),
    (0, express_validator_1.query)('status').optional().isIn(['pending', 'processing', 'success', 'failed', 'abandoned']),
], validate_1.validate, paymentsController_1.paymentsController.getAllAttempts);
// GET /api/payments/reconciliation - Reconciliation report
router.get('/reconciliation', [
    (0, express_validator_1.query)('from').optional().isISO8601().withMessage('from must be a valid date'),
    (0, express_validator_1.query)('to').optional().isISO8601().withMessage('to must be a valid date'),
], validate_1.validate, paymentsController_1.paymentsController.getReconciliationReport);
// GET /api/payments/:id - Single attempt
router.get('/:id', [(0, express_validator_1.param)('id').isMongoId().withMessage('Invalid attempt ID')], validate_1.validate, paymentsController_1.paymentsController.getAttemptById);
exports.default = router;
//# sourceMappingURL=payments.js.map