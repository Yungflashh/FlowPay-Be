import mongoose from 'mongoose';
import { IWebhookEvent } from '../types';
export declare const WebhookEvent: mongoose.Model<IWebhookEvent, {}, {}, {}, mongoose.Document<unknown, {}, IWebhookEvent, {}, {}> & IWebhookEvent & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
//# sourceMappingURL=WebhookEvent.d.ts.map