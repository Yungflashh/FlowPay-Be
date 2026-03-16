"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentAttempt = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const uuid_1 = require("uuid");
const PaymentAttemptSchema = new mongoose_1.Schema({
    planId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'RepaymentPlan',
        required: true,
        index: true,
    },
    businessId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    attemptNumber: { type: Number, required: true },
    amount: { type: Number, required: true },
    status: {
        type: String,
        enum: ['pending', 'processing', 'success', 'failed', 'abandoned'],
        default: 'pending',
        index: true,
    },
    paystackReference: {
        type: String,
        required: true,
        unique: true,
        index: true,
    },
    paystackTransactionId: { type: String },
    idempotencyKey: {
        type: String,
        unique: true,
        default: () => (0, uuid_1.v4)(),
    },
    failureReason: { type: String },
    nextRetryAt: { type: Date },
    retryCount: { type: Number, default: 0 },
    maxRetries: { type: Number, default: 3 },
    gatewayResponse: { type: String },
    paidAt: { type: Date },
}, { timestamps: true });
PaymentAttemptSchema.index({ planId: 1, attemptNumber: 1 });
PaymentAttemptSchema.index({ status: 1, nextRetryAt: 1 });
exports.PaymentAttempt = mongoose_1.default.model('PaymentAttempt', PaymentAttemptSchema);
//# sourceMappingURL=PaymentAttempt.js.map