"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const planController_1 = require("../controllers/planController");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const router = (0, express_1.Router)();
// All plan routes require authentication
router.use(auth_1.authenticate);
// GET /api/plans - List all plans
router.get('/', [
    (0, express_validator_1.query)('page').optional().isInt({ min: 1 }),
    (0, express_validator_1.query)('limit').optional().isInt({ min: 1, max: 100 }),
    (0, express_validator_1.query)('status').optional().isIn(['active', 'paused', 'completed', 'failed', 'cancelled']),
], validate_1.validate, planController_1.planController.getPlans);
// GET /api/plans/dashboard - Dashboard stats
router.get('/dashboard', planController_1.planController.getDashboardStats);
// GET /api/plans/:id - Get plan by ID
router.get('/:id', [(0, express_validator_1.param)('id').isMongoId().withMessage('Invalid plan ID')], validate_1.validate, planController_1.planController.getPlanById);
// POST /api/plans - Create a new plan
router.post('/', [
    (0, express_validator_1.body)('customerName').trim().notEmpty().withMessage('Customer name is required'),
    (0, express_validator_1.body)('customerEmail').isEmail().withMessage('Valid customer email is required'),
    (0, express_validator_1.body)('customerPhone').trim().notEmpty().withMessage('Customer phone is required'),
    (0, express_validator_1.body)('totalAmount').isFloat({ min: 100 }).withMessage('Total amount must be at least ₦100'),
    (0, express_validator_1.body)('installmentAmount').isFloat({ min: 1 }).withMessage('Installment amount is required'),
    (0, express_validator_1.body)('totalInstallments').isInt({ min: 1 }).withMessage('Total installments must be at least 1'),
    (0, express_validator_1.body)('frequency').isIn(['daily', 'weekly', 'biweekly', 'monthly']).withMessage('Invalid frequency'),
    (0, express_validator_1.body)('notes').optional().isLength({ max: 500 }),
], validate_1.validate, planController_1.planController.createPlan);
// POST /api/plans/authorize - Authorize a plan after Paystack callback
router.post('/authorize', [
    (0, express_validator_1.body)('planId').isMongoId().withMessage('Invalid plan ID'),
    (0, express_validator_1.body)('reference').notEmpty().withMessage('Transaction reference is required'),
], validate_1.validate, planController_1.planController.authorizePlan);
// PATCH /api/plans/:id/pause
router.patch('/:id/pause', [(0, express_validator_1.param)('id').isMongoId().withMessage('Invalid plan ID')], validate_1.validate, planController_1.planController.pausePlan);
// PATCH /api/plans/:id/resume
router.patch('/:id/resume', [(0, express_validator_1.param)('id').isMongoId().withMessage('Invalid plan ID')], validate_1.validate, planController_1.planController.resumePlan);
// PATCH /api/plans/:id/cancel
router.patch('/:id/cancel', [(0, express_validator_1.param)('id').isMongoId().withMessage('Invalid plan ID')], validate_1.validate, planController_1.planController.cancelPlan);
exports.default = router;
//# sourceMappingURL=plans.js.map