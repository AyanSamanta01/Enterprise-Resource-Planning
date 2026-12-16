import { AuditLogModel } from '../../models/AuditLog.js';
import { ApiError } from '../../utils/ApiError.js';
import { toCsv } from '../../utils/csv.js';
import { buildPaginationMeta } from '../../utils/pagination.js';

const DURATION_MONTHS = {
    '1m': 1,
    '3m': 3,
    '6m': 6,
};

function parseBoundaryDate(raw, endOfDay) {
    const trimmed = String(raw).trim();
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
    const iso = isDateOnly
        ? `${trimmed}${endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z'}`
        : trimmed;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
        throw ApiError.badRequest(`Invalid date value: ${raw}`);
    }
    return parsed;
}

function buildAuditFilter(query) {
    const filter = {};
    if (query.action) {
        filter.action = new RegExp(query.action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (query.entityType) {
        filter.entityType = new RegExp(`^${query.entityType.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
    if (query.userId) {
        filter.userId = query.userId;
    }

    let fromDate = null;
    let toDate = null;

    if (query.duration && query.duration !== 'custom') {
        const months = DURATION_MONTHS[query.duration];
        if (!months) {
            throw ApiError.badRequest('Invalid duration filter. Expected 1m, 3m, 6m, or custom.');
        }
        toDate = new Date();
        fromDate = new Date(toDate);
        fromDate.setMonth(fromDate.getMonth() - months);
    }
    else {
        if (query.from) {
            fromDate = parseBoundaryDate(query.from, false);
        }
        if (query.to) {
            toDate = parseBoundaryDate(query.to, true);
        }
    }

    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
        throw ApiError.badRequest('From date must be on or before To date.');
    }

    if (fromDate || toDate) {
        filter.createdAt = {};
        if (fromDate) {
            filter.createdAt.$gte = fromDate;
        }
        if (toDate) {
            filter.createdAt.$lte = toDate;
        }
    }

    return filter;
}

export const auditService = {
    async list(query) {
        const filter = buildAuditFilter(query);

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
                const usr = log.userId;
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

    async exportCsv(query) {
        const filter = buildAuditFilter(query);
        const items = await AuditLogModel.find(filter)
            .sort({ createdAt: -1 })
            .populate('userId', 'name email role')
            .lean();

        const headers = [
            'Timestamp (ISO)',
            'Action',
            'Entity Type',
            'Entity ID',
            'Actor Name',
            'Actor Email',
            'Actor Role',
            'Details (JSON)',
        ];

        const rows = items.map((log) => {
            const usr = log.userId;
            return [
                log.createdAt ? new Date(log.createdAt).toISOString() : '',
                log.action,
                log.entityType,
                log.entityId ?? '',
                usr?.name ?? '',
                usr?.email ?? '',
                usr?.role ?? '',
                JSON.stringify(log.metadataJson ?? {}),
            ];
        });

        return toCsv(headers, rows);
    },
};
