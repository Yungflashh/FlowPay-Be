"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentsController = void 0;
const PaymentAttempt_1 = require("../models/PaymentAttempt");
const RepaymentPlan_1 = require("../models/RepaymentPlan");
const apiResponse_1 = require("../utils/apiResponse");
const logger_1 = require("../utils/logger");
const mongoose_1 = require("mongoose");
exports.paymentsController = {
    async getAllAttempts(req, res) {
        try {
            const { status, page = '1', limit = '20' } = req.query;
            const pageNum = parseInt(page, 10);
            const limitNum = parseInt(limit, 10);
            const skip = (pageNum - 1) * limitNum;
            const query = {
                businessId: new mongoose_1.Types.ObjectId(req.user.id),
            };
            if (status)
                query.status = status;
            const [attempts, total] = await Promise.all([
                PaymentAttempt_1.PaymentAttempt.find(query)
                    .populate('planId', 'customerName customerEmail frequency totalInstallments')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limitNum),
                PaymentAttempt_1.PaymentAttempt.countDocuments(query),
            ]);
            (0, apiResponse_1.sendSuccess)(res, 'Payment attempts retrieved successfully.', attempts, 200, {
                pagination: {
                    page: pageNum,
                    limit: limitNum,
                    total,
                    pages: Math.ceil(total / limitNum),
                },
            });
        }
        catch (error) {
            logger_1.logger.error('Get all attempts error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to retrieve payment attempts.', 500);
        }
    },
    async getAttemptById(req, res) {
        try {
            const attempt = await PaymentAttempt_1.PaymentAttempt.findOne({
                _id: req.params.id,
                businessId: req.user.id,
            }).populate('planId', 'customerName customerEmail frequency totalAmount');
            if (!attempt) {
                (0, apiResponse_1.sendError)(res, 'Payment attempt not found.', 404);
                return;
            }
            (0, apiResponse_1.sendSuccess)(res, 'Payment attempt retrieved successfully.', attempt);
        }
        catch (error) {
            logger_1.logger.error('Get attempt error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to retrieve payment attempt.', 500);
        }
    },
    async getReconciliationReport(req, res) {
        try {
            const { from, to } = req.query;
            const startDate = from ? new Date(from) : (() => {
                const d = new Date();
                d.setDate(d.getDate() - 30);
                return d;
            })();
            const endDate = to ? new Date(to) : new Date();
            const businessObjId = new mongoose_1.Types.ObjectId(req.user.id);
            const [summary, byStatus, planSummary] = await Promise.all([
                PaymentAttempt_1.PaymentAttempt.aggregate([
                    {
                        $match: {
                            businessId: businessObjId,
                            createdAt: { $gte: startDate, $lte: endDate },
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            totalAttempts: { $sum: 1 },
                            totalSuccess: { $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } },
                            totalFailed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
                            totalAbandoned: { $sum: { $cond: [{ $eq: ['$status', 'abandoned'] }, 1, 0] } },
                            totalAmountCollected: {
                                $sum: { $cond: [{ $eq: ['$status', 'success'] }, '$amount', 0] },
                            },
                        },
                    },
                ]),
                PaymentAttempt_1.PaymentAttempt.aggregate([
                    {
                        $match: {
                            businessId: businessObjId,
                            createdAt: { $gte: startDate, $lte: endDate },
                        },
                    },
                    { $group: { _id: '$status', count: { $sum: 1 }, totalAmount: { $sum: '$amount' } } },
                ]),
                RepaymentPlan_1.RepaymentPlan.aggregate([
                    { $match: { businessId: businessObjId } },
                    {
                        $group: {
                            _id: '$status',
                            count: { $sum: 1 },
                            totalPortfolio: { $sum: '$totalAmount' },
                            totalCollected: { $sum: '$amountPaid' },
                        },
                    },
                ]),
            ]);
            (0, apiResponse_1.sendSuccess)(res, 'Reconciliation report generated.', {
                period: { from: startDate, to: endDate },
                summary: summary[0] || {
                    totalAttempts: 0, totalSuccess: 0, totalFailed: 0,
                    totalAbandoned: 0, totalAmountCollected: 0,
                },
                byStatus,
                planSummary,
            });
        }
        catch (error) {
            logger_1.logger.error('Reconciliation report error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to generate reconciliation report.', 500);
        }
    },
};
//# sourceMappingURL=paymentsController.js.map