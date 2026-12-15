import { AvailabilityStatus } from '../types/enums';

/**
 * Deterministically calculates inventory availability status from stock and reorder threshold.
 */
export function computeAvailabilityStatus(
  availableQty: number,
  reorderLevel: number
): AvailabilityStatus {
  if (availableQty <= 0) {
    return AvailabilityStatus.OUT_OF_STOCK;
  }
  if (availableQty <= reorderLevel) {
    return AvailabilityStatus.LOW_STOCK;
  }
  return AvailabilityStatus.IN_STOCK;
}
