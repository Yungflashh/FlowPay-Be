"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.planController = void 0;
const RepaymentPlan_1 = require("../models/RepaymentPlan");
const PaymentAttempt_1 = require("../models/PaymentAttempt");
const paystackService_1 = require("../services/paystackService");
const apiResponse_1 = require("../utils/apiResponse");
const logger_1 = require("../utils/logger");
const mongoose_1 = require("mongoose");
function calcNextCharge(frequency, startDate) {
    const base = startDate || new Date();
    const next = new Date(base);
    switch (frequency) {
        case 'daily':
            next.setDate(next.getDate() + 1);
            break;
        case 'weekly':
            next.setDate(next.getDate() + 7);
            break;
        case 'biweekly':
            next.setDate(next.getDate() + 14);
            break;
        case 'monthly':
            next.setMonth(next.getMonth() + 1);
            break;
    }
    return next;
}
exports.planController = {
    async createPlan(req, res) {
        try {
            const { customerName, customerEmail, customerPhone, totalAmount, installmentAmount, totalInstallments, frequency, notes, startDate, } = req.body;
            if (installmentAmount * totalInstallments !== totalAmount) {
                (0, apiResponse_1.sendError)(res, 'installmentAmount × totalInstallments must equal totalAmount.', 400);
                return;
            }
            const reference = paystackService_1.paystackService.generateReference('FP_INIT');
            const callbackUrl = `${process.env.FRONTEND_URL}/plans/authorize`;
            const initRes = await paystackService_1.paystackService.initializeTransaction({
                email: customerEmail,
                amount: installmentAmount,
                reference,
                metadata: { businessId: req.user.id, customerName, customerPhone },
                callback_url: callbackUrl,
            });
            const nextChargeDate = startDate ? new Date(startDate) : calcNextCharge(frequency);
            const plan = await RepaymentPlan_1.RepaymentPlan.create({
                businessId: new mongoose_1.Types.ObjectId(req.user.id),
                customerName, customerEmail, customerPhone,
                totalAmount, amountPaid: 0,
                installmentAmount, totalInstallments, paidInstallments: 0,
                frequency, status: 'active', nextChargeDate, notes,
            });
            logger_1.logger.info(`Repayment plan created: ${plan._id} for business ${req.user.id}`);
            (0, apiResponse_1.sendSuccess)(res, 'Repayment plan created. Share the authorization link with the customer.', {
                plan,
                authorizationUrl: initRes.data.authorization_url,
                reference: initRes.data.reference,
            }, 201);
        }
        catch (error) {
            logger_1.logger.error('Create plan error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to create repayment plan. Please try again.', 500);
        }
    },
    async authorizePlan(req, res) {
        try {
            const { planId, reference } = req.body;
            const plan = await RepaymentPlan_1.RepaymentPlan.findOne({
                _id: planId,
                businessId: req.user.id,
            });
            if (!plan) {
                (0, apiResponse_1.sendError)(res, 'Plan not found.', 404);
                return;
            }
            const verifyRes = await paystackService_1.paystackService.verifyTransaction(reference);
            if (verifyRes.data.status !== 'success') {
                (0, apiResponse_1.sendError)(res, 'Transaction verification failed. Authorization not granted.', 400);
                return;
            }
            await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(planId, {
                paystackAuthorizationCode: verifyRes.data.authorization.authorization_code,
                paystackCustomerCode: verifyRes.data.customer.customer_code,
                cardLast4: verifyRes.data.authorization.last4,
                cardBrand: verifyRes.data.authorization.brand,
                amountPaid: plan.installmentAmount,
                paidInstallments: 1,
                nextChargeDate: calcNextCharge(plan.frequency),
            });
            await PaymentAttempt_1.PaymentAttempt.create({
                planId: plan._id,
                businessId: plan.businessId,
                attemptNumber: 1,
                amount: plan.installmentAmount,
                status: 'success',
                paystackReference: reference,
                paystackTransactionId: verifyRes.data.id.toString(),
                retryCount: 0,
                maxRetries: 3,
                gatewayResponse: 'success',
                paidAt: new Date(),
            });
            (0, apiResponse_1.sendSuccess)(res, 'Plan authorized and first installment collected successfully.');
        }
        catch (error) {
            logger_1.logger.error('Authorize plan error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to authorize plan.', 500);
        }
    },
    async getPlans(req, res) {
        try {
            const { status, page = '1', limit = '10', search } = req.query;
            const pageNum = parseInt(page, 10);
            const limitNum = parseInt(limit, 10);
            const skip = (pageNum - 1) * limitNum;
            const query = { businessId: req.user.id };
            if (status)
                query.status = status;
            if (search) {
                query.$or = [
                    { customerName: { $regex: search, $options: 'i' } },
                    { customerEmail: { $regex: search, $options: 'i' } },
                ];
            }
            const [plans, total] = await Promise.all([
                RepaymentPlan_1.RepaymentPlan.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
                RepaymentPlan_1.RepaymentPlan.countDocuments(query),
            ]);
            (0, apiResponse_1.sendSuccess)(res, 'Plans retrieved successfully.', plans, 200, {
                pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
            });
        }
        catch (error) {
            logger_1.logger.error('Get plans error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to retrieve plans.', 500);
        }
    },
    async getPlanById(req, res) {
        try {
            const plan = await RepaymentPlan_1.RepaymentPlan.findOne({
                _id: req.params.id,
                businessId: req.user.id,
            });
            if (!plan) {
                (0, apiResponse_1.sendError)(res, 'Plan not found.', 404);
                return;
            }
            const attempts = await PaymentAttempt_1.PaymentAttempt.find({ planId: plan._id }).sort({ createdAt: -1 });
            (0, apiResponse_1.sendSuccess)(res, 'Plan retrieved successfully.', { plan, attempts });
        }
        catch (error) {
            logger_1.logger.error('Get plan error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to retrieve plan.', 500);
        }
    },
    async pausePlan(req, res) {
        try {
            const plan = await RepaymentPlan_1.RepaymentPlan.findOne({
                _id: req.params.id,
                businessId: req.user.id,
            });
            if (!plan) {
                (0, apiResponse_1.sendError)(res, 'Plan not found.', 404);
                return;
            }
            if (plan.status !== 'active') {
                (0, apiResponse_1.sendError)(res, `Cannot pause a plan with status: ${plan.status}.`, 400);
                return;
            }
            await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(req.params.id, { status: 'paused' });
            logger_1.logger.info(`Plan ${req.params.id} paused by business ${req.user.id}`);
            (0, apiResponse_1.sendSuccess)(res, 'Repayment plan paused successfully.');
        }
        catch (error) {
            logger_1.logger.error('Pause plan error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to pause plan.', 500);
        }
    },
    async resumePlan(req, res) {
        try {
            const plan = await RepaymentPlan_1.RepaymentPlan.findOne({
                _id: req.params.id,
                businessId: req.user.id,
            });
            if (!plan) {
                (0, apiResponse_1.sendError)(res, 'Plan not found.', 404);
                return;
            }
            if (plan.status !== 'paused') {
                (0, apiResponse_1.sendError)(res, `Cannot resume a plan with status: ${plan.status}.`, 400);
                return;
            }
            const nextChargeDate = calcNextCharge(plan.frequency);
            await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(req.params.id, { status: 'active', nextChargeDate });
            logger_1.logger.info(`Plan ${req.params.id} resumed by business ${req.user.id}`);
            (0, apiResponse_1.sendSuccess)(res, 'Repayment plan resumed successfully.', { nextChargeDate });
        }
        catch (error) {
            logger_1.logger.error('Resume plan error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to resume plan.', 500);
        }
    },
    async cancelPlan(req, res) {
        try {
            const plan = await RepaymentPlan_1.RepaymentPlan.findOne({
                _id: req.params.id,
                businessId: req.user.id,
            });
            if (!plan) {
                (0, apiResponse_1.sendError)(res, 'Plan not found.', 404);
                return;
            }
            if (['completed', 'cancelled'].includes(plan.status)) {
                (0, apiResponse_1.sendError)(res, `Plan is already ${plan.status}.`, 400);
                return;
            }
            await RepaymentPlan_1.RepaymentPlan.findByIdAndUpdate(req.params.id, { status: 'cancelled' });
            logger_1.logger.info(`Plan ${req.params.id} cancelled by business ${req.user.id}`);
            (0, apiResponse_1.sendSuccess)(res, 'Repayment plan cancelled successfully.');
        }
        catch (error) {
            logger_1.logger.error('Cancel plan error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to cancel plan.', 500);
        }
    },
    async getDashboardStats(req, res) {
        try {
            const businessId = req.user.id;
            const [statusCounts, recentPlans, recentAttempts] = await Promise.all([
                RepaymentPlan_1.RepaymentPlan.aggregate([
                    { $match: { businessId: new mongoose_1.Types.ObjectId(businessId) } },
                    { $group: { _id: '$status', count: { $sum: 1 }, totalAmount: { $sum: '$totalAmount' }, amountPaid: { $sum: '$amountPaid' } } },
                ]),
                RepaymentPlan_1.RepaymentPlan.find({ businessId }).sort({ createdAt: -1 }).limit(5),
                PaymentAttempt_1.PaymentAttempt.find({ businessId: new mongoose_1.Types.ObjectId(businessId) }).sort({ createdAt: -1 }).limit(10),
            ]);
            const stats = {
                active: 0, paused: 0, completed: 0, failed: 0, cancelled: 0,
                totalRevenue: 0, totalPortfolio: 0,
            };
            for (const s of statusCounts) {
                const key = s._id;
                if (key in stats)
                    stats[key] = s.count;
                stats.totalRevenue += s.amountPaid;
                stats.totalPortfolio += s.totalAmount;
            }
            (0, apiResponse_1.sendSuccess)(res, 'Dashboard stats retrieved.', { stats, recentPlans, recentAttempts });
        }
        catch (error) {
            logger_1.logger.error('Dashboard stats error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to retrieve dashboard stats.', 500);
        }
    },
};
//# sourceMappingURL=planController.js.map