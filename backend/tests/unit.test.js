import { describe, expect, it } from 'vitest';
import { AvailabilityStatus } from '../src/constants/enums.js';
import { computeAvailabilityStatus } from '../src/utils/availability.js';
import { cache } from '../src/utils/cache.js';
import { toCsv } from '../src/utils/csv.js';
import { buildPaginationMeta } from '../src/utils/pagination.js';
import { objectIdSchema } from '../src/utils/validation.js';

describe('ERP Backend Utilities (MongoDB / Mongoose)', () => {
    it('validates 24-hex MongoDB ObjectIds strictly', () => {
        expect(objectIdSchema.safeParse('675f1a2b3c4d5e6f7a8b9c0d').success).toBe(true);
        expect(objectIdSchema.safeParse('not-an-object-id').success).toBe(false);
        expect(objectIdSchema.safeParse('550e8400-e29b-41d4-a716-446655440000').success).toBe(false);
    });

    it('computes availability status deterministically', () => {
        expect(computeAvailabilityStatus(0, 50)).toBe(AvailabilityStatus.OUT_OF_STOCK);
        expect(computeAvailabilityStatus(-5, 50)).toBe(AvailabilityStatus.OUT_OF_STOCK);
        expect(computeAvailabilityStatus(50, 50)).toBe(AvailabilityStatus.LOW_STOCK);
        expect(computeAvailabilityStatus(20, 50)).toBe(AvailabilityStatus.LOW_STOCK);
        expect(computeAvailabilityStatus(51, 50)).toBe(AvailabilityStatus.IN_STOCK);
    });

    it('builds pagination metadata safely', () => {
        expect(buildPaginationMeta(2, 20, 45)).toEqual({
            page: 2,
            limit: 20,
            total: 45,
            totalPages: 3,
        });
        expect(buildPaginationMeta(1, 20, 0)).toEqual({
            page: 1,
            limit: 20,
            total: 0,
            totalPages: 1,
        });
    });

    it('formats RFC-4180 CSV with proper escaping', () => {
        const csv = toCsv(['SKU', 'Note'], [['STL-1', 'Steel, "Fe-500D"']]);
        expect(csv).toBe('SKU,Note\r\nSTL-1,"Steel, ""Fe-500D"""');
    });

    it('caches values and invalidates by prefix', async () => {
        cache.clear();
        let calls = 0;
        const val1 = await cache.getOrSet('dashboard:kpis', async () => {
            calls += 1;
            return { total: 8 };
        });
        const val2 = await cache.getOrSet('dashboard:kpis', async () => {
            calls += 1;
            return { total: 9 };
        });
        expect(val1).toEqual({ total: 8 });
        expect(val2).toEqual({ total: 8 });
        expect(calls).toBe(1);

        cache.invalidatePrefix('dashboard:');
        const val3 = await cache.getOrSet('dashboard:kpis', async () => {
            calls += 1;
            return { total: 10 };
        });
        expect(val3).toEqual({ total: 10 });
        expect(calls).toBe(2);
    });
});
