import { asyncHandler } from '../../utils/asyncHandler.js';
import { auditService } from './audit.service.js';

function buildExportFilename(query) {
    if (query.duration && query.duration !== 'custom') {
        return `audit-logs-${query.duration}.csv`;
    }
    if (query.from && query.to) {
        return `audit-logs-${query.from}-to-${query.to}.csv`;
    }
    if (query.from) {
        return `audit-logs-from-${query.from}.csv`;
    }
    if (query.to) {
        return `audit-logs-until-${query.to}.csv`;
    }
    return 'audit-logs.csv';
}

export const auditController = {
    list: asyncHandler(async (req, res) => {
        const result = await auditService.list(req.query);
        res.json({ success: true, data: result });
    }),

    exportCsv: asyncHandler(async (req, res) => {
        const csv = await auditService.exportCsv(req.query);
        const filename = buildExportFilename(req.query);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(csv);
    }),
};
