import { AuditLogModel } from '../../models/AuditLog';
import { buildPaginationMeta } from '../../utils/pagination';

export const auditService = {
  async list(query: {
    page: number;
    limit: number;
    action?: string;
    entityType?: string;
    userId?: string;
  }) {
    const filter: Record<string, unknown> = {};
    if (query.action) {
      filter.action = new RegExp(query.action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (query.entityType) {
      filter.entityType = new RegExp(
        `^${query.entityType.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
        'i'
      );
    }
    if (query.userId) {
      filter.userId = query.userId;
    }

    const [total, items] = await Promise.all([
      AuditLogModel.countDocuments(filter),
      AuditLogModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .populate('userId', 'name email role')
        .lean(),
    ]);

    return {
      items: items.map((log) => {
        const usr = log.userId as unknown as {
          _id: unknown;
          name: string;
          email: string;
          role: string;
        } | null;
        return {
          id: String(log._id),
          userId: usr ? String(usr._id) : null,
          action: log.action,
          entityType: log.entityType,
          entityId: log.entityId,
          metadataJson: log.metadataJson,
          createdAt: log.createdAt,
          user: usr
            ? { id: String(usr._id), name: usr.name, email: usr.email, role: usr.role }
            : null,
        };
      }),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  },
};
