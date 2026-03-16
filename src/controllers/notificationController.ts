import { Response } from 'express';
import { NotificationPreference } from '../models/NotificationPreference';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import { AuthenticatedRequest } from '../types';
import { Types } from 'mongoose';

export const notificationController = {
  async getPreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = new Types.ObjectId(req.user!.id);

      let prefs = await NotificationPreference.findOne({ userId });

      if (!prefs) {
        prefs = await NotificationPreference.create({ userId });
      }

      sendSuccess(res, 'Notification preferences retrieved.', {
        emailOnPaymentSuccess: prefs.emailOnPaymentSuccess,
        emailOnPaymentFailed: prefs.emailOnPaymentFailed,
        emailOnPlanCompleted: prefs.emailOnPlanCompleted,
        emailOnPlanCreated: prefs.emailOnPlanCreated,
        emailWeeklySummary: prefs.emailWeeklySummary,
      });
    } catch (error) {
      logger.error('Get notification preferences error:', error);
      sendError(res, 'Failed to retrieve notification preferences.', 500);
    }
  },

  async updatePreferences(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = new Types.ObjectId(req.user!.id);

      const allowedFields = [
        'emailOnPaymentSuccess',
        'emailOnPaymentFailed',
        'emailOnPlanCompleted',
        'emailOnPlanCreated',
        'emailWeeklySummary',
      ];

      const updates: Record<string, boolean> = {};
      for (const field of allowedFields) {
        if (typeof req.body[field] === 'boolean') {
          updates[field] = req.body[field];
        }
      }

      if (Object.keys(updates).length === 0) {
        sendError(res, 'No valid preference fields provided.', 400);
        return;
      }

      const prefs = await NotificationPreference.findOneAndUpdate(
        { userId },
        { $set: updates },
        { new: true, upsert: true }
      );

      sendSuccess(res, 'Notification preferences updated.', {
        emailOnPaymentSuccess: prefs.emailOnPaymentSuccess,
        emailOnPaymentFailed: prefs.emailOnPaymentFailed,
        emailOnPlanCompleted: prefs.emailOnPlanCompleted,
        emailOnPlanCreated: prefs.emailOnPlanCreated,
        emailWeeklySummary: prefs.emailWeeklySummary,
      });
    } catch (error) {
      logger.error('Update notification preferences error:', error);
      sendError(res, 'Failed to update notification preferences.', 500);
    }
  },
};
