import { Recommendation } from '../types/erp';

const BADGE_CLASSES: Record<Recommendation, string> = {
  BUY_NOW: 'badge-success',
  WAIT: 'badge-info',
  HOLD: 'badge-ghost',
};

const LABELS: Record<Recommendation, string> = {
  BUY_NOW: 'BUY NOW',
  WAIT: 'WAIT',
  HOLD: 'HOLD',
};

export function RecommendationBadge({ recommendation }: { recommendation: Recommendation | null }) {
  if (!recommendation) {
    return <span className="text-xs opacity-50">—</span>;
  }
  return (
    <span className={`badge badge-soft badge-sm font-semibold tracking-wide ${BADGE_CLASSES[recommendation]}`}>
      {LABELS[recommendation]}
    </span>
  );
}
