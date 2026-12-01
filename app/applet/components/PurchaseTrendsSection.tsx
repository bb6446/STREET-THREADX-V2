import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp, TrendingDown, Minus, Calendar, BarChart3, Clock, Zap, DollarSign } from 'lucide-react';
import { Order } from '../types';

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
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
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
      className={`p-3.5 border shadow-2xl font-mono text-[11px] space-y-2 min-w-[220px] backdrop-blur-md ${
        isDarkMode
          ? 'bg-zinc-950/95 border-zinc-700 text-zinc-100'
          : 'bg-white/95 border-zinc-300 text-zinc-900'
      }`}
    >
      <div className="font-bold border-b border-zinc-800/60 pb-1.5 flex items-center justify-between gap-4">
        <span>{row.month} Spend Analysis</span>
        <span className="text-[10px] text-zinc-400 tabular-nums">
          {primaryYear} vs {compareYear}
        </span>
      </div>

      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#0055ff] font-semibold">{primaryYear} Spend:</span>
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
  const [chartMode, setChartMode] = useState<'monthly' | 'cumulative' | 'velocity'>('monthly');
  const [timeRange, setTimeRange] = useState<'3M' | '6M' | '1Y' | 'ALL'>('1Y');

  const primaryYear = availablePrimaryYears.includes(selectedPrimaryYear)
    ? selectedPrimaryYear
    : availablePrimaryYears[0] || calendarCurrentYear;
  const compareYear = primaryYear - 1;

  // Filter orders based on time range and year
  const filteredOrders = useMemo(() => {
    const now = new Date();
    return orders.filter((order) => {
      if (order.status === 'CANCELLED') return;
      const d = new Date(order.date);
      if (isNaN(d.getTime())) return false;

      if (timeRange === '3M') {
        const threeMonthsAgo = new Date();
        threeMonthsAgo.setMonth(now.getMonth() - 3);
        return d >= threeMonthsAgo;
      } else if (timeRange === '6M') {
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(now.getMonth() - 6);
        return d >= sixMonthsAgo;
      } else if (timeRange === '1Y') {
        return d.getFullYear() === primaryYear;
      }
      return true; // ALL
    });
  }, [orders, timeRange, primaryYear]);

  const {
    monthlyData,
    primaryTotalSpend,
    compareTotalSpend,
    primaryOrderCount,
    compareOrderCount,
    yoyChangePercent,
    yoyNetDiff,
    peakMonth,
    avgOrderValue,
    growthVelocity,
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

    const aov = totalOrdersCurrent > 0 ? Math.round(runningCurrent / totalOrdersCurrent) : 0;
    const velocity = runningPrevious > 0 ? Math.round(((runningCurrent - runningPrevious) / runningPrevious) * 100) : (runningCurrent > 0 ? 100 : 0);

    return {
      monthlyData: buckets,
      primaryTotalSpend: runningCurrent,
      compareTotalSpend: runningPrevious,
      primaryOrderCount: totalOrdersCurrent,
      compareOrderCount: totalOrdersPrevious,
      yoyChangePercent: changePct,
      yoyNetDiff: netDiff,
      peakMonth: peak,
      avgOrderValue: aov,
      growthVelocity: velocity,
      hasAnySpend: runningCurrent > 0 || runningPrevious > 0,
    };
  }, [orders, primaryYear, compareYear]);

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4">
      <section
        id="customer-purchase-trends-section"
        data-testid="customer-purchase-trends-section"
        className={`p-4 sm:p-6 border shadow-sm rounded-none sm:rounded-lg ${
          isDarkMode ? 'bg-zinc-900/60 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900'
        } space-y-6 pb-24 sm:pb-8`}
      >
        {/* Header Row: Title & Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0055ff]" />
              <h2
                className={`text-sm font-black uppercase tracking-widest ${
                  isDarkMode ? 'text-white' : 'text-zinc-900'
                }`}
              >
                Member Profile & Spending Analytics
              </h2>
            </div>
            <p className="text-[11px] text-zinc-400">
              Comprehensive year-over-year spend intelligence, velocity metrics, and dynamic time-range analytics for {primaryYear}.
            </p>
          </div>

          {/* Single Header Row Controls: Timeframe Pills, Year Selector, Chart Mode Tabs */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Time-Range Filter Pills */}
            <div
              className={`flex items-center gap-1 p-0.5 border ${
                isDarkMode ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-100 border-zinc-300'
              }`}
            >
              {(['3M', '6M', '1Y', 'ALL'] as const).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setTimeRange(range)}
                  className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                    timeRange === range
                      ? 'bg-[#0055ff] text-white shadow-sm'
                      : isDarkMode
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {range === 'ALL' ? 'ALL-TIME' : range}
                </button>
              ))}
            </div>

            {/* Comparison Year Select */}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1 border text-[10px] font-mono min-h-[40px] sm:min-h-[36px] ${
                isDarkMode
                  ? 'bg-black/50 border-zinc-800 text-zinc-300'
                  : 'bg-white border-zinc-300 text-zinc-700'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#0055ff] shrink-0" />
              <label htmlFor="purchase-trends-year-select" className="text-zinc-400 select-none">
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

            {/* Chart Mode Tabs: Cumulative Area, Monthly Bars, Dual Velocity */}
            <div
              className={`flex items-center gap-1 p-0.5 border ${
                isDarkMode ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-100 border-zinc-300'
              }`}
            >
              <button
                type="button"
                onClick={() => setChartMode('monthly')}
                data-testid="yoy-mode-monthly"
                className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'monthly'
                    ? 'bg-[#0055ff] text-white shadow-sm'
                    : isDarkMode
                    ? 'text-zinc-400 hover:text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Monthly Bars
              </button>
              <button
                type="button"
                onClick={() => setChartMode('cumulative')}
                data-testid="yoy-mode-cumulative"
                className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'cumulative'
                    ? 'bg-[#0055ff] text-white shadow-sm'
                    : isDarkMode
                    ? 'text-zinc-400 hover:text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Cumulative Area
              </button>
              <button
                type="button"
                onClick={() => setChartMode('velocity')}
                data-testid="yoy-mode-velocity"
                className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  chartMode === 'velocity'
                    ? 'bg-[#0055ff] text-white shadow-sm'
                    : isDarkMode
                    ? 'text-zinc-400 hover:text-white'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Dual Velocity
              </button>
            </div>
          </div>
        </div>

        {/* 4-Column KPI Stat Grid: Total Spent, Peak Month, Avg Order Value, Growth Velocity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Spent */}
          <div
            className={`p-4 border transition-all ${
              isDarkMode ? 'bg-black/50 border-zinc-800/80 hover:border-zinc-700' : 'bg-white border-zinc-200 hover:border-zinc-300'
            } space-y-2`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
                Total Spent ({primaryYear})
              </span>
              <DollarSign className="w-4 h-4 text-[#0055ff]" />
            </div>
            <div
              className={`text-xl sm:text-2xl font-black tabular-nums truncate ${
                isDarkMode ? 'text-white' : 'text-zinc-900'
              }`}
            >
              ৳{primaryTotalSpend.toLocaleString()}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
              <span>{primaryOrderCount} orders</span>
              <span className="text-zinc-500">vs ৳{compareTotalSpend.toLocaleString()} ({compareYear})</span>
            </div>
          </div>

          {/* Card 2: Peak Month */}
          <div
            className={`p-4 border transition-all ${
              isDarkMode ? 'bg-black/50 border-zinc-800/80 hover:border-zinc-700' : 'bg-white border-zinc-200 hover:border-zinc-300'
            } space-y-2`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
                Peak Month ({primaryYear})
              </span>
              <Calendar className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-xl sm:text-2xl font-black text-[#4da6ff] tabular-nums truncate">
              ৳{peakMonth.amount.toLocaleString()}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
              <span>{peakMonth.amount > 0 ? peakMonth.month : 'None'}</span>
              <span className="text-emerald-400 font-bold">Highest Volume</span>
            </div>
          </div>

          {/* Card 3: Avg Order Value */}
          <div
            className={`p-4 border transition-all ${
              isDarkMode ? 'bg-black/50 border-zinc-800/80 hover:border-zinc-700' : 'bg-white border-zinc-200 hover:border-zinc-300'
            } space-y-2`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 tabular-nums">
                Avg Order Value (AOV)
              </span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <div
              className={`text-xl sm:text-2xl font-black tabular-nums truncate ${
                isDarkMode ? 'text-white' : 'text-zinc-900'
              }`}
            >
              ৳{avgOrderValue.toLocaleString()}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
              <span>Per transaction</span>
              <span className="text-zinc-500">Basket size</span>
            </div>
          </div>

          {/* Card 4: Growth Velocity */}
          <div
            className={`p-4 border transition-all ${
              isDarkMode ? 'bg-black/50 border-zinc-800/80 hover:border-zinc-700' : 'bg-white border-zinc-200 hover:border-zinc-300'
            } space-y-2`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Growth Velocity
              </span>
              <Zap className="w-4 h-4 text-purple-400" />
            </div>
            <div
              className={`text-xl sm:text-2xl font-black flex items-center gap-1.5 tabular-nums ${
                yoyNetDiff > 0
                  ? 'text-emerald-400'
                  : yoyNetDiff < 0
                  ? 'text-rose-400'
                  : 'text-zinc-400'
              }`}
            >
              {yoyNetDiff > 0 ? (
                <TrendingUp className="w-5 h-5 shrink-0" />
              ) : yoyNetDiff < 0 ? (
                <TrendingDown className="w-5 h-5 shrink-0" />
              ) : (
                <Minus className="w-5 h-5 shrink-0" />
              )}
              <span>
                {yoyChangePercent === null
                  ? 'New'
                  : `${yoyChangePercent > 0 ? '+' : ''}${yoyChangePercent}%`}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 tabular-nums">
              <span>{yoyNetDiff > 0 ? '+' : ''}৳{yoyNetDiff.toLocaleString()}</span>
              <span className="text-zinc-500">YoY Pace</span>
            </div>
          </div>
        </div>

        {/* Recharts Analytics Section */}
        <div
          className={`p-4 sm:p-6 border ${
            isDarkMode ? 'bg-black/40 border-zinc-800' : 'bg-white border-zinc-200'
          }`}
        >
          {!hasAnySpend ? (
            <div className="h-72 flex flex-col items-center justify-center text-center px-4">
              <BarChart3 className="w-8 h-8 text-zinc-500 mb-3" />
              <p
                className={`text-xs font-bold uppercase tracking-wider ${
                  isDarkMode ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                No Completed Orders in {compareYear}–{primaryYear}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1 max-w-md">
                Year-over-year spend comparisons and velocity analytics will appear here once non-cancelled orders exist in either {compareYear} or {primaryYear}.
              </p>
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%" minHeight={300} debounce={1}>
                {chartMode === 'monthly' ? (
                  <BarChart
                    data={monthlyData}
                    margin={{ top: 16, right: 16, left: -4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDarkMode ? '#27272a' : '#e4e4e7'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      stroke={isDarkMode ? '#a1a1aa' : '#71717a'}
                      fontSize={11}
                      tickLine={false}
                      axisLine={{ stroke: isDarkMode ? '#3f3f46' : '#d4d4d8' }}
                    />
                    <YAxis
                      stroke={isDarkMode ? '#a1a1aa' : '#71717a'}
                      fontSize={11}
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
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '12px', fontFamily: 'monospace' }} />
                    <Bar
                      dataKey="previousSpend"
                      name={`${compareYear} Spend`}
                      fill={isDarkMode ? '#52525b' : '#a1a1aa'}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                    <Bar
                      dataKey="currentSpend"
                      name={`${primaryYear} Spend`}
                      fill="#0055ff"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                ) : chartMode === 'cumulative' ? (
                  <AreaChart
                    data={monthlyData}
                    margin={{ top: 16, right: 16, left: -4, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="currentSpendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0055ff" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#0055ff" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="prevSpendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#71717a" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#71717a" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDarkMode ? '#27272a' : '#e4e4e7'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      stroke={isDarkMode ? '#a1a1aa' : '#71717a'}
                      fontSize={11}
                      tickLine={false}
                      axisLine={{ stroke: isDarkMode ? '#3f3f46' : '#d4d4d8' }}
                    />
                    <YAxis
                      stroke={isDarkMode ? '#a1a1aa' : '#71717a'}
                      fontSize={11}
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
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '12px', fontFamily: 'monospace' }} />
                    <Area
                      type="monotone"
                      dataKey="previousCumulative"
                      name={`${compareYear} Cumulative`}
                      stroke={isDarkMode ? '#71717a' : '#a1a1aa'}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#prevSpendGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="currentCumulative"
                      name={`${primaryYear} Cumulative`}
                      stroke="#0055ff"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#currentSpendGrad)"
                    />
                  </AreaChart>
                ) : (
                  <BarChart
                    data={monthlyData}
                    margin={{ top: 16, right: 16, left: -4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDarkMode ? '#27272a' : '#e4e4e7'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      stroke={isDarkMode ? '#a1a1aa' : '#71717a'}
                      fontSize={11}
                      tickLine={false}
                      axisLine={{ stroke: isDarkMode ? '#3f3f46' : '#d4d4d8' }}
                    />
                    <YAxis
                      stroke={isDarkMode ? '#a1a1aa' : '#71717a'}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `৳${val >= 1000 ? `${Math.round(val / 1000)}k` : val}`}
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
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '12px', fontFamily: 'monospace' }} />
                    <Bar
                      dataKey="deltaAmount"
                      name="Monthly Velocity Delta (৳)"
                      fill="#10b981"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
