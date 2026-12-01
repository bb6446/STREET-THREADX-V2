import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp, TrendingDown, Minus, Calendar, BarChart3 } from 'lucide-react';
import { Order } from '@/types';

interface PurchaseTrendsSectionProps {
  orders: Order[];
  isDarkMode: boolean;
}

interface MonthlyYoYDatum {
  month: string;
  monthIndex: number;
  currentSpend: number;
  previousSpend: number;
  currentOrders: number;
  previousOrders: number;
  currentCumulative: number;
  previousCumulative: number;
  deltaAmount: number;
  deltaPercent: number | null;
}

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const YoYTooltip: React.FC<{
  active?: boolean;
  payload?: any[];
  primaryYear: number;
  compareYear: number;
  isDarkMode: boolean;
}> = ({ active, payload, primaryYear, compareYear, isDarkMode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row: MonthlyYoYDatum | undefined = payload[0]?.payload;
  if (!row) return null;

  const deltaPositive = row.deltaAmount > 0;
  const deltaNegative = row.deltaAmount < 0;

  return (
    <div
      className={`p-3.5 border shadow-2xl font-mono text-[11px] space-y-2 min-w-[220px] ${
        isDarkMode
          ? 'bg-zinc-950/95 border-zinc-700 text-zinc-100'
          : 'bg-white border-zinc-300 text-zinc-900'
      }`}
    >
      <div className="font-bold border-b border-zinc-800/60 pb-1.5 flex items-center justify-between gap-4">
        <span>{row.month} Spend Comparison</span>
        <span className="text-[10px] text-zinc-400 tabular-nums">
          {primaryYear} vs {compareYear}
        </span>
      </div>

      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#4da6ff] font-semibold">{primaryYear} Spend:</span>
          <span className="font-bold">
            ৳{row.currentSpend.toLocaleString()} ({row.currentOrders} order
            {row.currentOrders === 1 ? '' : 's'})
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-zinc-400 font-semibold">{compareYear} Spend:</span>
          <span className="font-bold">
            ৳{row.previousSpend.toLocaleString()} ({row.previousOrders} order
            {row.previousOrders === 1 ? '' : 's'})
          </span>
        </div>
      </div>

      <div className="pt-1.5 border-t border-zinc-800/60 flex items-center justify-between gap-4 tabular-nums">
        <span className="text-zinc-400">YoY Delta:</span>
        <span
          className={`font-bold ${
            deltaPositive
              ? 'text-emerald-400'
              : deltaNegative
              ? 'text-rose-400'
              : 'text-zinc-400'
          }`}
        >
          {deltaPositive ? '+' : ''}
          ৳{row.deltaAmount.toLocaleString()}
          {row.deltaPercent !== null &&
            ` (${row.deltaPercent > 0 ? '+' : ''}${row.deltaPercent}%)`}
        </span>
      </div>
    </div>
  );
};

export const PurchaseTrendsSection: React.FC<PurchaseTrendsSectionProps> = ({
  orders,
  isDarkMode,
}) => {
  const calendarCurrentYear = new Date().getFullYear();

  const availablePrimaryYears = useMemo(() => {
    const yearsSet = new Set<number>([calendarCurrentYear]);
    orders.forEach((order) => {
      if (order.status === 'CANCELLED') return;
      const parsed = new Date(order.date);
      if (!isNaN(parsed.getTime())) {
        yearsSet.add(parsed.getFullYear());
      }
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [orders, calendarCurrentYear]);

  const [selectedPrimaryYear, setSelectedPrimaryYear] = useState<number>(
    availablePrimaryYears[0] || calendarCurrentYear
  );
  const [chartMode, setChartMode] = useState<'monthly' | 'cumulative'>('monthly');

  const primaryYear = availablePrimaryYears.includes(selectedPrimaryYear)
    ? selectedPrimaryYear
    : availablePrimaryYears[0] || calendarCurrentYear;
  const compareYear = primaryYear - 1;

  const {
    monthlyData,
    primaryTotalSpend,
    compareTotalSpend,
    primaryOrderCount,
    compareOrderCount,
    yoyChangePercent,
    yoyNetDiff,
    peakMonth,
    hasAnySpend,
  } = useMemo(() => {
    const buckets: MonthlyYoYDatum[] = MONTH_LABELS.map((month, monthIndex) => ({
      month,
      monthIndex,
      currentSpend: 0,
      previousSpend: 0,
      currentOrders: 0,
      previousOrders: 0,
      currentCumulative: 0,
      previousCumulative: 0,
      deltaAmount: 0,
      deltaPercent: null,
    }));

    orders.forEach((order) => {
      if (order.status === 'CANCELLED') return;
      const d = new Date(order.date);
      if (isNaN(d.getTime())) return;

      const yr = d.getFullYear();
      const mIdx = d.getMonth();
      const amount = Number(order.total) || 0;

      if (yr === primaryYear) {
        buckets[mIdx].currentSpend += amount;
        buckets[mIdx].currentOrders += 1;
      } else if (yr === compareYear) {
        buckets[mIdx].previousSpend += amount;
        buckets[mIdx].previousOrders += 1;
      }
    });

    let runningCurrent = 0;
    let runningPrevious = 0;
    let totalOrdersCurrent = 0;
    let totalOrdersPrevious = 0;
    let peak = { month: 'None', amount: 0 };

    buckets.forEach((row) => {
      runningCurrent += row.currentSpend;
      runningPrevious += row.previousSpend;
      totalOrdersCurrent += row.currentOrders;
      totalOrdersPrevious += row.previousOrders;

      row.currentCumulative = runningCurrent;
      row.previousCumulative = runningPrevious;
      row.deltaAmount = row.currentSpend - row.previousSpend;
      row.deltaPercent =
        row.previousSpend > 0
          ? Math.round(((row.currentSpend - row.previousSpend) / row.previousSpend) * 100)
          : null;

      if (row.currentSpend > peak.amount) {
        peak = { month: row.month, amount: row.currentSpend };
      }
    });

    const netDiff = runningCurrent - runningPrevious;
    const changePct =
      runningPrevious > 0
        ? Math.round(((runningCurrent - runningPrevious) / runningPrevious) * 100)
        : runningCurrent > 0
        ? null
        : 0;

    return {
      monthlyData: buckets,
      primaryTotalSpend: runningCurrent,
      compareTotalSpend: runningPrevious,
      primaryOrderCount: totalOrdersCurrent,
      compareOrderCount: totalOrdersPrevious,
      yoyChangePercent: changePct,
      yoyNetDiff: netDiff,
      peakMonth: peak,
      hasAnySpend: runningCurrent > 0 || runningPrevious > 0,
    };
  }, [orders, primaryYear, compareYear]);

  return (
    <section
      id="customer-purchase-trends-section"
      data-testid="customer-purchase-trends-section"
      className={`p-6 border ${
        isDarkMode ? 'bg-zinc-900/30 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
      } space-y-5`}
    >
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0055ff]" />
            <h2
              className={`text-sm font-black uppercase tracking-widest ${
                isDarkMode ? 'text-white' : 'text-zinc-900'
              }`}
            >
              Purchase Trends
            </h2>
          </div>
          <p className="text-[11px] text-zinc-400">
            Year-over-year spend comparison across {primaryYear} vs {compareYear} from your order history.
          </p>
        </div>

        {/* Controls: Comparison Year & Chart Mode */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 border text-[10px] font-mono ${
              isDarkMode
                ? 'bg-black/50 border-zinc-800 text-zinc-300'
                : 'bg-white border-zinc-300 text-zinc-700'
            }`}
          >
            <Calendar className="w-3 h-3 text-[#0055ff]" />
            <label htmlFor="purchase-trends-year-select" className="text-zinc-400">
              Compare:
            </label>
            <select
              id="purchase-trends-year-select"
              value={primaryYear}
              onChange={(e) => setSelectedPrimaryYear(Number(e.target.value))}
              className={`bg-transparent font-bold outline-none cursor-pointer tabular-nums ${
                isDarkMode ? 'text-white' : 'text-zinc-900'
              }`}
            >
              {availablePrimaryYears.map((yr) => (
                <option
                  key={yr}
                  value={yr}
                  className={isDarkMode ? 'bg-zinc-950 text-white' : 'bg-white text-zinc-900'}
                >
                  {yr} vs {yr - 1}
                </option>
              ))}
            </select>
          </div>

          <div
            className={`flex items-center gap-1 p-0.5 border ${
              isDarkMode ? 'bg-zinc-950 border-zinc-800' : 'bg-white border-zinc-300'
            }`}
          >
            <button
              type="button"
              onClick={() => setChartMode('monthly')}
              data-testid="yoy-mode-monthly"
              className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                chartMode === 'monthly'
                  ? 'bg-[#0055ff] text-white'
                  : isDarkMode
                  ? 'text-zinc-400 hover:text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Monthly Spend
            </button>
            <button
              type="button"
              onClick={() => setChartMode('cumulative')}
              data-testid="yoy-mode-cumulative"
              className={`px-2.5 py-1 text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                chartMode === 'cumulative'
                  ? 'bg-[#0055ff] text-white'
                  : isDarkMode
                  ? 'text-zinc-400 hover:text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Cumulative YoY
            </button>
          </div>
        </div>
      </div>

      {/* YoY KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          className={`p-3.5 border ${
            isDarkMode ? 'bg-black/40 border-zinc-800' : 'bg-white border-zinc-200'
          } space-y-1`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
            {primaryYear} Spend
          </div>
          <div
            className={`text-lg font-black tabular-nums ${
              isDarkMode ? 'text-white' : 'text-zinc-900'
            }`}
          >
            ৳{primaryTotalSpend.toLocaleString()}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
            {primaryOrderCount} order{primaryOrderCount === 1 ? '' : 's'}
          </div>
        </div>

        <div
          className={`p-3.5 border ${
            isDarkMode ? 'bg-black/40 border-zinc-800' : 'bg-white border-zinc-200'
          } space-y-1`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
            {compareYear} Spend
          </div>
          <div
            className={`text-lg font-black tabular-nums ${
              isDarkMode ? 'text-zinc-300' : 'text-zinc-700'
            }`}
          >
            ৳{compareTotalSpend.toLocaleString()}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
            {compareOrderCount} order{compareOrderCount === 1 ? '' : 's'}
          </div>
        </div>

        <div
          className={`p-3.5 border ${
            isDarkMode ? 'bg-black/40 border-zinc-800' : 'bg-white border-zinc-200'
          } space-y-1`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            YoY Change
          </div>
          <div
            className={`text-lg font-black flex items-center gap-1.5 tabular-nums ${
              yoyNetDiff > 0
                ? 'text-emerald-400'
                : yoyNetDiff < 0
                ? 'text-rose-400'
                : 'text-zinc-400'
            }`}
          >
            {yoyNetDiff > 0 ? (
              <TrendingUp className="w-4 h-4 shrink-0" />
            ) : yoyNetDiff < 0 ? (
              <TrendingDown className="w-4 h-4 shrink-0" />
            ) : (
              <Minus className="w-4 h-4 shrink-0" />
            )}
            <span>
              {yoyChangePercent === null
                ? 'New'
                : `${yoyChangePercent > 0 ? '+' : ''}${yoyChangePercent}%`}
            </span>
          </div>
          <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
            {yoyNetDiff > 0 ? '+' : ''}৳{yoyNetDiff.toLocaleString()} vs {compareYear}
          </div>
        </div>

        <div
          className={`p-3.5 border ${
            isDarkMode ? 'bg-black/40 border-zinc-800' : 'bg-white border-zinc-200'
          } space-y-1`}
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
            Peak Month ({primaryYear})
          </div>
          <div className="text-lg font-black text-[#4da6ff] tabular-nums">
            ৳{peakMonth.amount.toLocaleString()}
          </div>
          <div className="text-[10px] font-mono text-zinc-500">
            {peakMonth.amount > 0 ? `${peakMonth.month} ${primaryYear}` : 'No spend recorded'}
          </div>
        </div>
      </div>

      {/* Recharts YoY Chart */}
      <div
        className={`p-4 sm:p-5 border ${
          isDarkMode ? 'bg-black/40 border-zinc-800' : 'bg-white border-zinc-200'
        }`}
      >
        {!hasAnySpend ? (
          <div className="h-64 flex flex-col items-center justify-center text-center px-4">
            <BarChart3 className="w-6 h-6 text-zinc-500 mb-2" />
            <p
              className={`text-xs font-bold uppercase tracking-wider ${
                isDarkMode ? 'text-zinc-300' : 'text-zinc-700'
              }`}
            >
              No Completed Orders in {compareYear}–{primaryYear}
            </p>
            <p className="text-[11px] text-zinc-500 mt-1 max-w-md">
              Year-over-year spend comparisons will appear here once non-cancelled orders exist in either {compareYear} or {primaryYear}.
            </p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minHeight={270} debounce={1}>
              {chartMode === 'monthly' ? (
                <BarChart
                  data={monthlyData}
                  margin={{ top: 12, right: 12, left: -8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDarkMode ? '#1f1f23' : '#e4e4e7'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    stroke={isDarkMode ? '#71717a' : '#71717a'}
                    fontSize={10}
                    tickLine={false}
                    axisLine={{ stroke: isDarkMode ? '#27272a' : '#e4e4e7' }}
                  />
                  <YAxis
                    stroke={isDarkMode ? '#71717a' : '#71717a'}
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) =>
                      `৳${val >= 1000 ? `${Math.round(val / 1000)}k` : val}`
                    }
                  />
                  <Tooltip
                    content={
                      <YoYTooltip
                        primaryYear={primaryYear}
                        compareYear={compareYear}
                        isDarkMode={isDarkMode}
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="previousSpend"
                    name={`${compareYear}`}
                    fill={isDarkMode ? '#52525b' : '#a1a1aa'}
                    radius={[2, 2, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    dataKey="currentSpend"
                    name={`${primaryYear}`}
                    fill="#0055ff"
                    radius={[2, 2, 0, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              ) : (
                <LineChart
                  data={monthlyData}
                  margin={{ top: 12, right: 12, left: -8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDarkMode ? '#1f1f23' : '#e4e4e7'}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="month"
                    stroke={isDarkMode ? '#71717a' : '#71717a'}
                    fontSize={10}
                    tickLine={false}
                    axisLine={{ stroke: isDarkMode ? '#27272a' : '#e4e4e7' }}
                  />
                  <YAxis
                    stroke={isDarkMode ? '#71717a' : '#71717a'}
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) =>
                      `৳${val >= 1000 ? `${Math.round(val / 1000)}k` : val}`
                    }
                  />
                  <Tooltip
                    content={
                      <YoYTooltip
                        primaryYear={primaryYear}
                        compareYear={compareYear}
                        isDarkMode={isDarkMode}
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Line
                    type="monotone"
                    dataKey="previousCumulative"
                    name={`${compareYear} YTD`}
                    stroke={isDarkMode ? '#71717a' : '#a1a1aa'}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="currentCumulative"
                    name={`${primaryYear} YTD`}
                    stroke="#0055ff"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#0055ff' }}
                    activeDot={{ r: 6, fill: '#0055ff', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
};
