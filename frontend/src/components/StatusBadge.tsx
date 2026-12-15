import { AvailabilityStatus } from '../types/erp';

const BADGE_CLASSES: Record<AvailabilityStatus, string> = {
  IN_STOCK: 'badge-success',
  LOW_STOCK: 'badge-warning',
  OUT_OF_STOCK: 'badge-error',
};

const LABELS: Record<AvailabilityStatus, string> = {
  IN_STOCK: 'In Stock',
  LOW_STOCK: 'Low Stock',
  OUT_OF_STOCK: 'Out of Stock',
};

export function StatusBadge({ status }: { status: AvailabilityStatus }) {
  return (
    <span className={`badge badge-soft badge-sm gap-1.5 font-medium ${BADGE_CLASSES[status]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {LABELS[status]}
    </span>
  );
}
