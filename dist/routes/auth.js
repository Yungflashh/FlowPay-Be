"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const authController_1 = require("../controllers/authController");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const router = (0, express_1.Router)();
// POST /api/auth/register
router.post('/register', [
    (0, express_validator_1.body)('businessName').trim().notEmpty().withMessage('Business name is required').isLength({ max: 100 }),
    (0, express_validator_1.body)('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
    (0, express_validator_1.body)('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    (0, express_validator_1.body)('phone').trim().notEmpty().withMessage('Phone number is required'),
], validate_1.validate, authController_1.authController.register);
// POST /api/auth/login
router.post('/login', [
    (0, express_validator_1.body)('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
    (0, express_validator_1.body)('password').notEmpty().withMessage('Password is required'),
], validate_1.validate, authController_1.authController.login);
// GET /api/auth/profile
router.get('/profile', auth_1.authenticate, authController_1.authController.getProfile);
// PUT /api/auth/profile
router.put('/profile', auth_1.authenticate, [
    (0, express_validator_1.body)('businessName').optional().trim().isLength({ min: 1, max: 100 }),
    (0, express_validator_1.body)('phone').optional().trim().notEmpty(),
], validate_1.validate, authController_1.authController.updateProfile);
// PUT /api/auth/change-password
router.put('/change-password', auth_1.authenticate, [
    (0, express_validator_1.body)('currentPassword').notEmpty().withMessage('Current password is required'),
    (0, express_validator_1.body)('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
], validate_1.validate, authController_1.authController.changePassword);
exports.default = router;
//# sourceMappingURL=auth.js.map