import mongoose, { Schema } from 'mongoose';
import { NotificationType } from '../constants/enums.js';

const notificationSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
        type: String,
        enum: Object.values(NotificationType),
        required: true,
        index: true,
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    severity: {
        type: String,
        enum: ['info', 'success', 'warning', 'error'],
        default: 'info',
    },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    link: { type: String, default: null },
    metadataJson: { type: Schema.Types.Mixed, default: {} },
}, {
    collection: 'notifications',
    timestamps: true,
    toJSON: {
        transform(_doc, ret) {
            ret.id = String(ret._id);
            ret.userId = String(ret.userId);
            delete ret._id;
            delete ret.__v;
            return ret;
        },
    },
});

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });

export const NotificationModel = mongoose.model('Notification', notificationSchema);
