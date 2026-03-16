import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { User } from '../models/User';
import { PasswordReset } from '../models/PasswordReset';
import cloudinary from '../config/cloudinary';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { AuthenticatedRequest } from '../types';

const generateToken = (id: string, email: string, fullName: string): string => {
  const secret = process.env.JWT_SECRET || 'fallback_secret';
  return jwt.sign({ id, email, fullName }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  } as jwt.SignOptions);
};

const userResponse = (user: { _id: unknown; fullName: string; email: string; phone: string; avatar?: string; isVerified: boolean; createdAt: Date }) => ({
  id: user._id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  avatar: user.avatar || '',
  isVerified: user.isVerified,
  createdAt: user.createdAt,
});

export const authController = {
  async register(req: Request, res: Response): Promise<void> {
    try {
      const { fullName, email, password, phone } = req.body;

      const existingUser = await User.findOne({ email: email.toLowerCase() });
      if (existingUser) {
        sendError(res, 'An account with this email already exists.', 409);
        return;
      }

      const user = await User.create({ fullName, email, password, phone });
      const token = generateToken(user._id.toString(), user.email, user.fullName);

      logger.info(`New user registered: ${email}`);

      sendSuccess(res, 'Account created successfully. Welcome to FlowPay!', {
        token,
        user: userResponse(user),
      }, 201);
    } catch (error) {
      logger.error('Register error:', error);
      sendError(res, 'Failed to create account. Please try again.', 500);
    }
  },

  async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;

      const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
      if (!user) {
        sendError(res, 'Invalid email or password.', 401);
        return;
      }

      if (!user.isActive) {
        sendError(res, 'Your account has been deactivated. Please contact support.', 403);
        return;
      }

      const isPasswordValid = await user.comparePassword(password);
      if (!isPasswordValid) {
        sendError(res, 'Invalid email or password.', 401);
        return;
      }

      const token = generateToken(user._id.toString(), user.email, user.fullName);

      logger.info(`User logged in: ${email}`);

      sendSuccess(res, 'Login successful. Welcome back!', {
        token,
        user: userResponse(user),
      });
    } catch (error) {
      logger.error('Login error:', error);
      sendError(res, 'Login failed. Please try again.', 500);
    }
  },

  async getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = await User.findById(req.user?.id);
      if (!user) {
        sendError(res, 'User not found.', 404);
        return;
      }

      sendSuccess(res, 'Profile retrieved successfully.', userResponse(user));
    } catch (error) {
      logger.error('Get profile error:', error);
      sendError(res, 'Failed to retrieve profile.', 500);
    }
  },

  async updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { fullName, phone } = req.body;
      const user = await User.findByIdAndUpdate(
        req.user?.id,
        { fullName, phone },
        { new: true, runValidators: true }
      );

      if (!user) {
        sendError(res, 'User not found.', 404);
        return;
      }

      sendSuccess(res, 'Profile updated successfully.', userResponse(user));
    } catch (error) {
      logger.error('Update profile error:', error);
      sendError(res, 'Failed to update profile.', 500);
    }
  },

  async uploadAvatar(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.file) {
        sendError(res, 'No image file provided.', 400);
        return;
      }

      // Upload to Cloudinary from buffer
      const result = await new Promise<{ secure_url: string }>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'flowpay/avatars',
            transformation: [
              { width: 300, height: 300, crop: 'fill', gravity: 'face' },
              { quality: 'auto', fetch_format: 'auto' },
            ],
            public_id: `user_${req.user!.id}`,
            overwrite: true,
          },
          (error, result) => {
            if (error || !result) reject(error || new Error('Upload failed'));
            else resolve(result);
          }
        );
        stream.end(req.file!.buffer);
      });

      const user = await User.findByIdAndUpdate(
        req.user!.id,
        { avatar: result.secure_url },
        { new: true }
      );

      if (!user) {
        sendError(res, 'User not found.', 404);
        return;
      }

      logger.info(`Avatar uploaded for user ${req.user!.id}`);

      sendSuccess(res, 'Avatar uploaded successfully.', {
        avatar: result.secure_url,
        user: userResponse(user),
      });
    } catch (error) {
      logger.error('Upload avatar error:', error);
      sendError(res, 'Failed to upload avatar. Please try again.', 500);
    }
  },

  async changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { currentPassword, newPassword } = req.body;
      const user = await User.findById(req.user?.id).select('+password');

      if (!user) {
        sendError(res, 'User not found.', 404);
        return;
      }

      const isValid = await user.comparePassword(currentPassword);
      if (!isValid) {
        sendError(res, 'Current password is incorrect.', 400);
        return;
      }

      user.password = newPassword;
      await user.save();

      sendSuccess(res, 'Password changed successfully.');
    } catch (error) {
      logger.error('Change password error:', error);
      sendError(res, 'Failed to change password.', 500);
    }
  },

  async forgotPassword(req: Request, res: Response): Promise<void> {
    try {
      const { email } = req.body;

      const user = await User.findOne({ email: email.toLowerCase() });

      if (user) {
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

        await PasswordReset.create({ userId: user._id, token, expiresAt });

        const resetLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${token}`;
        logger.info(`Password reset link for ${email}: ${resetLink}`);
      }

      sendSuccess(res, 'If an account exists with that email, we\'ve sent a password reset link.');
    } catch (error) {
      logger.error('Forgot password error:', error);
      sendError(res, 'Failed to process request. Please try again.', 500);
    }
  },

  async resetPassword(req: Request, res: Response): Promise<void> {
    try {
      const { token, newPassword } = req.body;

      const resetRecord = await PasswordReset.findOne({
        token,
        used: false,
        expiresAt: { $gt: new Date() },
      });

      if (!resetRecord) {
        sendError(res, 'Invalid or expired reset token.', 400);
        return;
      }

      const user = await User.findById(resetRecord.userId).select('+password');
      if (!user) {
        sendError(res, 'User not found.', 404);
        return;
      }

      user.password = newPassword;
      await user.save();

      resetRecord.used = true;
      await resetRecord.save();

      logger.info(`Password reset successful for user: ${user.email}`);

      sendSuccess(res, 'Password has been reset successfully.');
    } catch (error) {
      logger.error('Reset password error:', error);
      sendError(res, 'Failed to reset password. Please try again.', 500);
    }
  },
};
