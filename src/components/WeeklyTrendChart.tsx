import { TrendingDown } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LocalBriefing } from '../types/airQuality.ts';
import {
  buildWeeklyTrendSeries,
  type WeeklyTrendChartPoint,
} from '../utils/airCalculations.ts';

interface WeeklyTrendChartProps {
  briefing: LocalBriefing;
  projectedIndoorUg: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: WeeklyTrendChartPoint }>;
}

function TrendTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const point = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-sm text-xs">
      <div className="flex items-center justify-between gap-4 font-semibold text-slate-900 mb-1">
        <span>{point.day}</span>
        <span className="font-mono font-normal text-slate-500 tabular-nums">
          {point.windKmh} km/h wind
        </span>
      </div>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4 text-amber-800">
          <span>Outdoor AQI</span>
          <span className="font-semibold">
            {point.outdoorAqi} ({point.pm25Ug} µg/m³)
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 text-teal-800">
          <span>Indoor Protected</span>
          <span className="font-semibold">AQI {point.indoorProtectedAqi}</span>
        </div>
      </div>
    </div>
  );
}

export function WeeklyTrendChart({
  briefing,
  projectedIndoorUg,
}: WeeklyTrendChartProps) {
  const series = buildWeeklyTrendSeries(briefing, projectedIndoorUg);

  const peakDay = series.reduce((best, cur) =>
    cur.outdoorAqi > best.outdoorAqi ? cur : best
  );
  const cleanestDay = series.reduce((best, cur) =>
    cur.outdoorAqi < best.outdoorAqi ? cur : best
  );
  const avgOutdoorAqi = Math.round(
    series.reduce((sum, pt) => sum + pt.outdoorAqi, 0) / series.length
  );
  const avgIndoorAqi = Math.round(
    series.reduce((sum, pt) => sum + pt.indoorProtectedAqi, 0) / series.length
  );
  const indoorReductionPct = Math.max(
    0,
    Math.round(((avgOutdoorAqi - avgIndoorAqi) / Math.max(1, avgOutdoorAqi)) * 100)
  );

  const maxAqi = Math.max(
    140,
    ...series.map((pt) => pt.outdoorAqi)
  );
  const yDomainMax = Math.ceil((maxAqi + 20) / 25) * 25;

  return (
    <section
      aria-label="7-day predicted air quality trend"
      className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200"
    >
      <div className="lg:col-span-8 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              7-Day Predicted Air Quality Trend · {briefing.city.split(',')[0]}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Projected street AQI trajectory vs. your protected indoor air over the next week.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="w-3 h-0.5 bg-amber-600 rounded-xs" aria-hidden="true" />
              Outdoor AQI
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
              <span className="w-3 h-0.5 bg-teal-700 rounded-xs" aria-hidden="true" />
              Indoor Protected
            </span>
          </div>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={series}
              margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, yDomainMax]}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<TrendTooltip />} />
              <ReferenceLine
                y={100}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                label={{
                  value: 'AQI 100',
                  position: 'insideTopRight',
                  fill: '#64748b',
                  fontSize: 10,
                }}
              />
              <Line
                type="monotone"
                dataKey="outdoorAqi"
                name="Outdoor AQI"
                stroke="#d97706"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#d97706', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#b45309', stroke: '#ffffff', strokeWidth: 2 }}
              />
              <Line
                type="monotone"
                dataKey="indoorProtectedAqi"
                name="Indoor Protected AQI"
                stroke="#0f766e"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#0f766e', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#115e59', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-teal-800 mb-2">
            <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Weekly Outlook Summary</span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
              <span className="text-slate-500">Peak Smog Risk</span>
              <span className="font-mono font-semibold text-amber-800 tabular-nums">
                {peakDay.day} · AQI {peakDay.outdoorAqi} ({peakDay.windKmh} km/h)
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
              <span className="text-slate-500">Cleanest Air Day</span>
              <span className="font-mono font-semibold text-teal-800 tabular-nums">
                {cleanestDay.day} · AQI {cleanestDay.outdoorAqi} ({cleanestDay.windKmh} km/h)
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span className="text-slate-500">7-Day Protected Avg</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                AQI {avgIndoorAqi} (-{indoorReductionPct}%)
              </span>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-100 pt-2.5">
          Higher mid-week breezes near {cleanestDay.windKmh} km/h help clear morning inversion haze; pre-seal rooms ahead of {peakDay.day}.
        </p>
      </div>
    </section>
  );
}
