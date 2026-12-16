import mongoose, { Schema } from 'mongoose';

const auditLogSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true, trim: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: String, required: true, trim: true },
    metadataJson: { type: Schema.Types.Mixed, default: {} },
}, {
    collection: 'audit_logs',
    timestamps: { createdAt: true, updatedAt: false },
});

auditLogSchema.index({ entityType: 1, createdAt: -1 });
auditLogSchema.index({ userId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

export const AuditLogModel = mongoose.model('AuditLog', auditLogSchema);
