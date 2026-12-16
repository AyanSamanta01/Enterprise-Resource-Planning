import { AvailabilityStatus } from '../constants/enums.js';

/**
 * Deterministically calculates inventory availability status from stock and reorder threshold.
 */
export function computeAvailabilityStatus(availableQty, reorderLevel) {
    if (availableQty <= 0) {
        return AvailabilityStatus.OUT_OF_STOCK;
    }
    if (availableQty <= reorderLevel) {
        return AvailabilityStatus.LOW_STOCK;
    }
    return AvailabilityStatus.IN_STOCK;
}
