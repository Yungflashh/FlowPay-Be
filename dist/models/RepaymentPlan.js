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
exports.RepaymentPlan = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const uuid_1 = require("uuid");
const RepaymentPlanSchema = new mongoose_1.Schema({
    businessId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    customerName: {
        type: String,
        required: [true, 'Customer name is required'],
        trim: true,
    },
    customerEmail: {
        type: String,
        required: [true, 'Customer email is required'],
        lowercase: true,
        trim: true,
    },
    customerPhone: {
        type: String,
        required: [true, 'Customer phone is required'],
        trim: true,
    },
    totalAmount: {
        type: Number,
        required: [true, 'Total amount is required'],
        min: [100, 'Minimum amount is ₦100'],
    },
    amountPaid: { type: Number, default: 0 },
    installmentAmount: {
        type: Number,
        required: [true, 'Installment amount is required'],
    },
    totalInstallments: {
        type: Number,
        required: [true, 'Total installments is required'],
        min: [1, 'Minimum 1 installment'],
    },
    paidInstallments: { type: Number, default: 0 },
    frequency: {
        type: String,
        enum: ['daily', 'weekly', 'biweekly', 'monthly'],
        required: [true, 'Frequency is required'],
    },
    status: {
        type: String,
        enum: ['active', 'paused', 'completed', 'failed', 'cancelled'],
        default: 'active',
        index: true,
    },
    nextChargeDate: {
        type: Date,
        required: true,
        index: true,
    },
    paystackCustomerCode: { type: String },
    paystackAuthorizationCode: { type: String },
    cardLast4: { type: String },
    cardBrand: { type: String },
    idempotencyKey: {
        type: String,
        unique: true,
        default: () => (0, uuid_1.v4)(),
    },
    notes: { type: String, maxlength: 500 },
}, { timestamps: true });
RepaymentPlanSchema.index({ businessId: 1, status: 1 });
RepaymentPlanSchema.index({ nextChargeDate: 1, status: 1 });
exports.RepaymentPlan = mongoose_1.default.model('RepaymentPlan', RepaymentPlanSchema);
//# sourceMappingURL=RepaymentPlan.js.map