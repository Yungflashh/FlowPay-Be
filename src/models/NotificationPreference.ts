import mongoose, { Schema, Document, Types } from 'mongoose';

export interface INotificationPreference extends Document {
  userId: Types.ObjectId;
  emailOnPaymentSuccess: boolean;
  emailOnPaymentFailed: boolean;
  emailOnPlanCompleted: boolean;
  emailOnPlanCreated: boolean;
  emailWeeklySummary: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationPreferenceSchema = new Schema<INotificationPreference>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  emailOnPaymentSuccess: { type: Boolean, default: true },
  emailOnPaymentFailed: { type: Boolean, default: true },
  emailOnPlanCompleted: { type: Boolean, default: true },
  emailOnPlanCreated: { type: Boolean, default: true },
  emailWeeklySummary: { type: Boolean, default: false },
}, { timestamps: true });

export const NotificationPreference = mongoose.model<INotificationPreference>('NotificationPreference', NotificationPreferenceSchema);
