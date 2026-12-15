import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ForecastPoint } from '../types/erp';

interface HistoryPoint {
  recordedAt: string;
  price: number;
}

interface ForecastChartProps {
  history: HistoryPoint[];
  forecasts: ForecastPoint[];
  unit: string;
}

export function ForecastChart({ history, forecasts, unit }: ForecastChartProps) {
  // Aggregate historical points by day to keep the chart crisp
  const dailyHistory = new Map<string, number[]>();
  for (const h of history) {
    const day = h.recordedAt.slice(0, 10);
    const arr = dailyHistory.get(day) ?? [];
    arr.push(h.price);
    dailyHistory.set(day, arr);
  }

  const chartData: Array<{
    date: string;
    actualPrice: number | null;
    predictedPrice: number | null;
    bandRange: [number, number] | null;
  }> = Array.from(dailyHistory.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-45)
    .map(([day, vals]) => ({
      date: day,
      actualPrice: Number((vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2)),
      predictedPrice: null,
      bandRange: null,
    }));

  // Connect last actual point smoothly to first predicted point
  if (chartData.length > 0 && forecasts.length > 0) {
    const lastActual = chartData[chartData.length - 1];
    lastActual.predictedPrice = lastActual.actualPrice;
  }

  for (const f of forecasts) {
    chartData.push({
      date: f.targetDate.slice(0, 10),
      actualPrice: null,
      predictedPrice: f.predictedPrice,
      bandRange: [f.lowerBound, f.upperBound],
    });
  }

  if (chartData.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/40 text-sm text-slate-400">
        No historical or forecast data available yet.
      </div>
    );
  }

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis
            dataKey="date"
            stroke="#94a3b8"
            tick={{ fontSize: 11 }}
            tickFormatter={(v: string) => v.slice(5)}
          />
          <YAxis
            stroke="#94a3b8"
            tick={{ fontSize: 11 }}
            domain={['auto', 'auto']}
            tickFormatter={(v: number) => `₹${v.toLocaleString('en-IN')}`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              borderRadius: '0.5rem',
              fontSize: '12px',
            }}
            formatter={(value: unknown, name: string) => {
              if (Array.isArray(value)) {
                return [
                  `₹${Number(value[0]).toLocaleString('en-IN')} – ₹${Number(value[1]).toLocaleString('en-IN')}`,
                  'Confidence Interval (10th–90th pct)',
                ];
              }
              return [
                `₹${Number(value).toLocaleString('en-IN')} / ${unit}`,
                name === 'actualPrice' ? 'Historical Price' : 'Predicted Price',
              ];
            }}
          />
          <Area
            type="monotone"
            dataKey="bandRange"
            stroke="none"
            fill="#6366f1"
            fillOpacity={0.18}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="actualPrice"
            stroke="#38bdf8"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="predictedPrice"
            stroke="#a855f7"
            strokeWidth={2.5}
            strokeDasharray="5 4"
            dot={{ r: 2.5, fill: '#a855f7' }}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
