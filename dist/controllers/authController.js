"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authController = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const User_1 = require("../models/User");
const apiResponse_1 = require("../utils/apiResponse");
const logger_1 = require("../utils/logger");
const generateToken = (id, email, businessName) => {
    const secret = process.env.JWT_SECRET || 'fallback_secret';
    return jsonwebtoken_1.default.sign({ id, email, businessName }, secret, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    });
};
exports.authController = {
    async register(req, res) {
        try {
            const { businessName, email, password, phone } = req.body;
            const existingUser = await User_1.User.findOne({ email: email.toLowerCase() });
            if (existingUser) {
                (0, apiResponse_1.sendError)(res, 'An account with this email already exists.', 409);
                return;
            }
            const user = await User_1.User.create({ businessName, email, password, phone });
            const token = generateToken(user._id.toString(), user.email, user.businessName);
            logger_1.logger.info(`New business registered: ${email}`);
            (0, apiResponse_1.sendSuccess)(res, 'Account created successfully. Welcome to FlowPay!', {
                token,
                user: {
                    id: user._id,
                    businessName: user.businessName,
                    email: user.email,
                    phone: user.phone,
                    isVerified: user.isVerified,
                    createdAt: user.createdAt,
                },
            }, 201);
        }
        catch (error) {
            logger_1.logger.error('Register error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to create account. Please try again.', 500);
        }
    },
    async login(req, res) {
        try {
            const { email, password } = req.body;
            const user = await User_1.User.findOne({ email: email.toLowerCase() }).select('+password');
            if (!user) {
                (0, apiResponse_1.sendError)(res, 'Invalid email or password.', 401);
                return;
            }
            if (!user.isActive) {
                (0, apiResponse_1.sendError)(res, 'Your account has been deactivated. Please contact support.', 403);
                return;
            }
            const isPasswordValid = await user.comparePassword(password);
            if (!isPasswordValid) {
                (0, apiResponse_1.sendError)(res, 'Invalid email or password.', 401);
                return;
            }
            const token = generateToken(user._id.toString(), user.email, user.businessName);
            logger_1.logger.info(`User logged in: ${email}`);
            (0, apiResponse_1.sendSuccess)(res, 'Login successful. Welcome back!', {
                token,
                user: {
                    id: user._id,
                    businessName: user.businessName,
                    email: user.email,
                    phone: user.phone,
                    isVerified: user.isVerified,
                    createdAt: user.createdAt,
                },
            });
        }
        catch (error) {
            logger_1.logger.error('Login error:', error);
            (0, apiResponse_1.sendError)(res, 'Login failed. Please try again.', 500);
        }
    },
    async getProfile(req, res) {
        try {
            const user = await User_1.User.findById(req.user?.id);
            if (!user) {
                (0, apiResponse_1.sendError)(res, 'User not found.', 404);
                return;
            }
            (0, apiResponse_1.sendSuccess)(res, 'Profile retrieved successfully.', {
                id: user._id,
                businessName: user.businessName,
                email: user.email,
                phone: user.phone,
                isVerified: user.isVerified,
                createdAt: user.createdAt,
            });
        }
        catch (error) {
            logger_1.logger.error('Get profile error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to retrieve profile.', 500);
        }
    },
    async updateProfile(req, res) {
        try {
            const { businessName, phone } = req.body;
            const user = await User_1.User.findByIdAndUpdate(req.user?.id, { businessName, phone }, { new: true, runValidators: true });
            if (!user) {
                (0, apiResponse_1.sendError)(res, 'User not found.', 404);
                return;
            }
            (0, apiResponse_1.sendSuccess)(res, 'Profile updated successfully.', {
                id: user._id,
                businessName: user.businessName,
                email: user.email,
                phone: user.phone,
            });
        }
        catch (error) {
            logger_1.logger.error('Update profile error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to update profile.', 500);
        }
    },
    async changePassword(req, res) {
        try {
            const { currentPassword, newPassword } = req.body;
            const user = await User_1.User.findById(req.user?.id).select('+password');
            if (!user) {
                (0, apiResponse_1.sendError)(res, 'User not found.', 404);
                return;
            }
            const isValid = await user.comparePassword(currentPassword);
            if (!isValid) {
                (0, apiResponse_1.sendError)(res, 'Current password is incorrect.', 400);
                return;
            }
            user.password = newPassword;
            await user.save();
            (0, apiResponse_1.sendSuccess)(res, 'Password changed successfully.');
        }
        catch (error) {
            logger_1.logger.error('Change password error:', error);
            (0, apiResponse_1.sendError)(res, 'Failed to change password.', 500);
        }
    },
};
//# sourceMappingURL=authController.js.map