const BADGE_CLASSES = {
    BUY_NOW: 'badge-success',
    WAIT: 'badge-info',
    HOLD: 'badge-ghost',
};

const LABELS = {
    BUY_NOW: 'BUY NOW',
    WAIT: 'WAIT',
    HOLD: 'HOLD',
};

export function RecommendationBadge({ recommendation }) {
    if (!recommendation) {
        return <span className="text-xs opacity-50">—</span>;
    }
    return (<span className={`badge badge-soft badge-sm font-semibold tracking-wide ${BADGE_CLASSES[recommendation]}`}>
      {LABELS[recommendation]}
    </span>);
}
