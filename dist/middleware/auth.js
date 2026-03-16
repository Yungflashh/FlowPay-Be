"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const apiResponse_1 = require("../utils/apiResponse");
const User_1 = require("../models/User");
const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            (0, apiResponse_1.sendError)(res, 'Access denied. No token provided.', 401);
            return;
        }
        const token = authHeader.split(' ')[1];
        if (!token) {
            (0, apiResponse_1.sendError)(res, 'Access denied. Invalid token format.', 401);
            return;
        }
        const secret = process.env.JWT_SECRET || 'fallback_secret';
        const decoded = jsonwebtoken_1.default.verify(token, secret);
        const user = await User_1.User.findById(decoded.id).select('-password');
        if (!user || !user.isActive) {
            (0, apiResponse_1.sendError)(res, 'User not found or deactivated.', 401);
            return;
        }
        req.user = {
            id: decoded.id,
            email: decoded.email,
            businessName: decoded.businessName,
        };
        next();
    }
    catch (error) {
        if (error instanceof jsonwebtoken_1.default.TokenExpiredError) {
            (0, apiResponse_1.sendError)(res, 'Token has expired. Please login again.', 401);
            return;
        }
        if (error instanceof jsonwebtoken_1.default.JsonWebTokenError) {
            (0, apiResponse_1.sendError)(res, 'Invalid token. Please login again.', 401);
            return;
        }
        (0, apiResponse_1.sendError)(res, 'Authentication failed.', 500);
    }
};
exports.authenticate = authenticate;
//# sourceMappingURL=auth.js.map