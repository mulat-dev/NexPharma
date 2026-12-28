import { useMemo, useState } from 'react';
import {
  DownloadSimple as Download,
} from '@phosphor-icons/react';
import {
  CashCoinsIcon,
  CashCoinsMutedIcon,
  ProfitTrendIcon,
  WarehouseStockIcon,
  ExpiryHourglassIcon,
  RxClipboardIcon,
  OrdersBagIcon,
} from '../components/ClinicalIcons';
import { usePharmacy } from '../context/PharmacyContext';
import { StatusBadge } from '../components/UiPrimitives';
import {
  downloadCsv,
  formatCurrency,
  getBatchAvailable,
  getBatchStatus,
} from '../utils/format';

const WEEKLY_BASE = [
  { offsetDays: -6, sales: 28400, profit: 8950, marginPct: 31.5 },
  { offsetDays: -5, sales: 33900, profit: 11850, marginPct: 35.0 },
  { offsetDays: -4, sales: 30800, profit: 9250, marginPct: 30.0 },
  { offsetDays: -3, sales: 39200, profit: 14120, marginPct: 36.0 },
  { offsetDays: -2, sales: 42150, profit: 15600, marginPct: 37.0 },
  { offsetDays: -1, sales: 36200, profit: 11900, marginPct: 32.9 },
  { offsetDays: 0, sales: 42800, profit: 15450, marginPct: 36.1 },
];

function buildSmoothCurvePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function getShortDayLabel(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function DashboardView() {
  const {
    state,
    setActiveRoute,
    pendingRxCount,
    batchAlertCount,
    pushToast,
  } = usePharmacy();
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const currency = state.settings.currency;

  const extraOrdersTotal = useMemo(() => {
    const baseCount = 4;
    if (state.orders.length <= baseCount) return 0;
    return state.orders
      .slice(0, state.orders.length - baseCount)
      .reduce((sum, o) => sum + o.total, 0);
  }, [state.orders]);

  const todaySales = 14820.5 + extraOrdersTotal;
  const totalOrdersToday = 184 + Math.max(0, state.orders.length - 4);
  const monthlyGrossProfit = 106868.15 + extraOrdersTotal * 0.342;
  const monthlySales = 312480 + extraOrdersTotal;

  const { eligibleUnits, eligibleValue, skuCount } = useMemo(() => {
    const branchBatches = state.batches;
    const units = branchBatches.reduce((sum, b) => sum + getBatchAvailable(b), 0);
    const val = branchBatches.reduce((sum, b) => sum + getBatchAvailable(b) * b.unitCost, 0);
    return {
      eligibleUnits: 41250 + (units - 2376),
      eligibleValue: 184920 + (val - 17850),
      skuCount: 2828 + state.products.length,
    };
  }, [state.batches, state.products.length]);

  const pendingRxList = useMemo(
    () =>
      state.prescriptions
        .filter((p) => p.status === 'Pending' || p.status === 'Under Review')
        .slice(0, 3),
    [state.prescriptions]
  );

  const alertBatches = useMemo(
    () =>
      state.batches
        .map((b) => ({
          ...b,
          avail: getBatchAvailable(b),
          status: getBatchStatus(b, state.settings.expiryWindowDays),
        }))
        .filter((b) => b.status !== 'Eligible')
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
        .slice(0, 4),
    [state.batches, state.settings.expiryWindowDays]
  );

  const handleExportCsv = () => {
    downloadCsv(
      'nexpharma-dashboard-orders.csv',
      ['Order ID', 'Channel', 'Customer', 'Branch', 'Payment', 'Total', 'Status', 'Created At'],
      state.orders.map((o) => [
        o.id,
        o.channel,
        o.customerName,
        o.branch,
        o.paymentMethod,
        o.total.toFixed(2),
        o.status,
        o.createdAt,
      ])
    );
    pushToast('Dashboard orders CSV downloaded.');
  };

  const branchShort = state.activeBranch.split('—')[0].trim();

  return (
    <div className="flex flex-col gap-6">
      {/* Page Title Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
            Operations Dashboard
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            Real-time sales, FEFO batch stock valuation, and prescription review status for {branchShort}.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-sm font-semibold whitespace-nowrap"
          >
            <Download className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 12-Column KPI Summary Grid */}
      <section aria-label="Key Performance Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-4 items-stretch">
        <article className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-emerald-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Today&apos;s Sales</h2>
            <CashCoinsIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {formatCurrency(todaySales, currency)}
            </p>
            <p className="text-[13px] font-medium text-primary tabular-nums">
              +12.4% vs. yesterday ({totalOrdersToday} orders)
            </p>
          </div>
        </article>

        <article className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-cyan-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Monthly Gross Profit</h2>
            <ProfitTrendIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {formatCurrency(monthlyGrossProfit, currency)}
            </p>
            <p className="text-[13px] text-light-on-surface-variant tabular-nums">
              34.2% margin on {formatCurrency(monthlySales, currency)} sales
            </p>
          </div>
        </article>

        <article className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-teal-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Eligible Stock Value</h2>
            <WarehouseStockIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {formatCurrency(eligibleValue, currency)}
            </p>
            <p className="text-[13px] text-light-on-surface-variant tabular-nums">
              {skuCount.toLocaleString()} SKUs · {eligibleUnits.toLocaleString()} units
            </p>
          </div>
        </article>

        <article
          onClick={() => setActiveRoute('inventory')}
          className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-amber-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group cursor-pointer"
        >
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Expiring Soon (FEFO)</h2>
            <ExpiryHourglassIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {formatCurrency(
                state.batches
                  .filter((b) => getBatchStatus(b, state.settings.expiryWindowDays) === 'Expiring')
                  .reduce((sum, b) => sum + getBatchAvailable(b) * b.unitCost, 0),
                currency
              )}
            </p>
            <p className="text-[13px] font-medium text-[#B86E08] tabular-nums">
              {batchAlertCount} batches &lt; {state.settings.expiryWindowDays}d · {pendingRxCount} Rx pending
            </p>
          </div>
        </article>
      </section>

      {/* Middle 12-Column Row: Sales Trend (8 cols) + Prescription Queue (4 cols) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {(() => {
          const posCount = state.orders.filter((o) => o.channel !== 'Online').length;
          const totalOrd = Math.max(1, state.orders.length);
          const posPct = state.orders.length > 0 ? Math.round((posCount / totalOrd) * 100) : 82;
          const onlinePct = 100 - posPct;
          const sym = currency === 'ETB' ? 'Br ' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
          const chartSeries = WEEKLY_BASE.map((d) => {
            const isToday = d.offsetDays === 0;
            const sales = isToday ? d.sales + extraOrdersTotal : d.sales;
            const profit = isToday ? d.profit + extraOrdersTotal * 0.342 : d.profit;
            const margin = sales > 0 ? (profit / sales) * 100 : d.marginPct;
            return {
              label: getShortDayLabel(d.offsetDays),
              sales,
              profit,
              margin,
            };
          });
          const maxAxis = Math.ceil(Math.max(50000, ...chartSeries.map((c) => c.sales)) / 10000) * 10000;
          const totalSales7d = chartSeries.reduce((s, c) => s + c.sales, 0);
          const totalProfit7d = chartSeries.reduce((s, c) => s + c.profit, 0);

          const W = 680;
          const H = 235;
          const padL = 52;
          const padR = 16;
          const padT = 14;
          const padB = 30;
          const plotW = W - padL - padR;
          const plotH = H - padT - padB;
          const stepX = plotW / chartSeries.length;
          const barW = Math.min(26, stepX * 0.28);
          const yForVal = (v: number) => padT + plotH - (v / maxAxis) * plotH;
          // Margin curve mapped cleanly across the 18%-50% visual band in middle of plot
          const marginPts = chartSeries.map((c, idx) => ({
            x: padL + idx * stepX + stepX / 2,
            y: padT + plotH - ((Math.min(48, Math.max(18, c.margin)) - 12) / 42) * plotH,
          }));
          const curvePath = buildSmoothCurvePath(marginPts);
          const yTicks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => Math.round(maxAxis * t));
          const hoveredItem = hoveredDay ? chartSeries.find((c) => c.label === hoveredDay) ?? null : null;

          return (
            <article className="xl:col-span-8 bg-light-surface border border-light-outline-variant rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col justify-between gap-4 min-w-0">
              <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <CashCoinsMutedIcon size={28} className="mt-0.5" />
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <h2 className="text-lg sm:text-xl font-semibold text-light-on-surface leading-snug">
                      Sales &amp; Gross Profit Trend
                    </h2>
                    <p className="text-xs sm:text-[13px] text-light-on-surface-variant">
                      Combined POS and online store revenue over the past 7 days
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-light-on-surface-variant">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#087F65] inline-block" />
                      Net Sales
                    </span>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#8EC7B1] inline-block" />
                      Gross Profit
                    </span>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#C98212] inline-block" />
                      Gross Margin %
                    </span>
                  </div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-light-outline-variant bg-light-surface-container-low text-[11px] font-semibold text-light-on-surface-variant tabular-nums whitespace-nowrap">
                    {posPct}% POS · {onlinePct}% Online
                  </span>
                </div>
              </header>

              <div className="relative w-full overflow-x-auto scrollbar-subtle -mx-1 px-1">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full min-w-[460px] sm:min-w-0 h-[215px] sm:h-[235px] overflow-visible"
                  role="img"
                  aria-label="Combo chart showing 7-day Net Sales, Gross Profit bars, and Gross Margin percentage trend curve"
                >
                  {/* Horizontal gridlines + Y-axis labels */}
                  {yTicks.map((tick) => {
                    const y = yForVal(tick);
                    const lbl = tick === 0 ? `${sym}0` : `${sym}${Math.round(tick / 1000)}k`;
                    return (
                      <g key={tick}>
                        <line
                          x1={padL}
                          x2={W - padR}
                          y1={y}
                          y2={y}
                          stroke={tick === 0 ? '#D4DDD9' : '#EBF0EE'}
                          strokeWidth={tick === 0 ? '1.2' : '1'}
                        />
                        <text
                          x={padL - 10}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="11"
                          fill="#526C65"
                        >
                          {lbl}
                        </text>
                      </g>
                    );
                  })}

                  {/* Paired vertical bars */}
                  {chartSeries.map((c, idx) => {
                    const center = padL + idx * stepX + stepX / 2;
                    const salesH = Math.max(4, (c.sales / maxAxis) * plotH);
                    const profitH = Math.max(4, (c.profit / maxAxis) * plotH);
                    const isHover = hoveredDay === c.label;
                    return (
                      <g
                        key={c.label}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredDay(c.label)}
                        onMouseLeave={() => setHoveredDay(null)}
                      >
                        <rect
                          x={padL + idx * stepX + 4}
                          y={padT}
                          width={stepX - 8}
                          height={plotH}
                          rx="8"
                          fill={isHover ? '#E0F5ED' : 'transparent'}
                          fillOpacity="0.45"
                        />
                        {/* Net Sales bar */}
                        <rect
                          x={center - barW - 2}
                          y={padT + plotH - salesH}
                          width={barW}
                          height={salesH}
                          rx="4"
                          fill="#087F65"
                          className="animate-bar-grow-y"
                        />
                        {/* Gross Profit bar */}
                        <rect
                          x={center + 2}
                          y={padT + plotH - profitH}
                          width={barW}
                          height={profitH}
                          rx="4"
                          fill="#8EC7B1"
                          className="animate-bar-grow-y"
                        />
                        {/* X-axis Date label */}
                        <text
                          x={center}
                          y={H - 8}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight={idx === chartSeries.length - 1 ? '600' : '500'}
                          fill={idx === chartSeries.length - 1 ? '#172B27' : '#526C65'}
                        >
                          {c.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Smooth Gross Margin % overlay curve */}
                  <path
                    d={curvePath}
                    fill="none"
                    stroke="#C98212"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-none animate-svg-draw"
                  />
                  {marginPts.map((pt, idx) => {
                    const isHover = hoveredDay === chartSeries[idx].label;
                    return isHover ? (
                      <circle
                        key={`pt-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r="5"
                        fill="#C98212"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                        className="pointer-events-none"
                      />
                    ) : null;
                  })}
                </svg>

                {hoveredItem ? (
                  <div className="absolute top-2 right-4 bg-[#172B27] text-white text-[11px] rounded-xl px-3 py-2 shadow-lg pointer-events-none z-10 tabular-nums">
                    <div className="font-semibold mb-0.5">{hoveredItem.label}</div>
                    <div>Net Sales: {formatCurrency(hoveredItem.sales, currency)}</div>
                    <div className="text-[#9EE0C5]">Gross Profit: {formatCurrency(hoveredItem.profit, currency)}</div>
                    <div className="text-[#F8C96D]">Gross Margin: {hoveredItem.margin.toFixed(1)}%</div>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant">
                <span className="text-[13px] text-light-on-surface-variant tabular-nums">
                  7-Day Total: {formatCurrency(totalSales7d, currency)} Net Sales ·{' '}
                  {formatCurrency(totalProfit7d, currency)} Gross Profit
                </span>
                <span className="text-xs font-semibold text-primary tabular-nums">
                  Avg Margin {((totalProfit7d / Math.max(1, totalSales7d)) * 100).toFixed(1)}%
                </span>
              </div>
            </article>
          );
        })()}

        {/* Prescription Review Queue Card */}
        <article className="xl:col-span-4 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <header className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <RxClipboardIcon size={28} className="mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <h2 className="text-xl font-semibold text-light-on-surface">Prescription Queue</h2>
                <p className="text-[13px] text-light-on-surface-variant">Awaiting licensed pharmacist review</p>
              </div>
            </div>
            <StatusBadge
              variant={pendingRxCount > 0 ? 'warning' : 'success'}
              label={`${pendingRxCount} Pending`}
            />
          </header>

          {pendingRxList.length === 0 ? (
            <div className="py-8 text-center text-sm text-light-on-surface-variant">
              All prescriptions reviewed and cleared.
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-light-outline-variant">
              {pendingRxList.map((rx, idx) => (
                <li key={rx.id}>
                  <button
                    type="button"
                    onClick={() => setActiveRoute('prescriptions')}
                    className="w-full py-3 flex items-center justify-between gap-2 text-left hover:bg-light-surface-container-low rounded-lg px-1.5 -mx-1.5 transition-colors"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-mono text-xs font-medium text-light-on-surface truncate">
                        {rx.id} · {rx.patientName}
                      </span>
                      <span className="text-[13px] text-light-on-surface-variant truncate">{rx.summary}</span>
                    </div>
                    <span
                      className={`text-xs font-semibold tabular-nums shrink-0 ${
                        idx === 0 && rx.isUrgent ? 'text-error' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {rx.submittedAgo}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <footer className="pt-3 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setActiveRoute('prescriptions')}
              className="w-full inline-flex items-center justify-center min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark transition-colors text-sm font-semibold"
            >
              Review Prescription Queue
            </button>
          </footer>
        </article>
      </section>

      {/* Bottom 12-Column Row: Inventory Batch Alerts (7 cols) + Recent Orders (5 cols) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <article className="xl:col-span-7 bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <header className="p-6 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <ExpiryHourglassIcon size={28} />
              <div className="flex flex-col gap-0.5">
                <h2 className="text-xl font-semibold text-light-on-surface">Batch Expiry &amp; Low-Stock Alerts</h2>
                <p className="text-[13px] text-light-on-surface-variant">
                  FEFO-excluded expired lots and batches below reorder threshold
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveRoute('inventory')}
              className="text-[13px] font-semibold text-primary hover:text-primary-dark transition-colors"
            >
              Manage Batches
            </button>
          </header>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-[13px] font-medium text-light-on-surface-variant">
                    Medicine
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant">
                    Batch No.
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant">
                    Expiry
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant text-right">
                    Available
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-[13px] font-medium text-light-on-surface-variant">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {alertBatches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-light-on-surface-variant">
                      No active expiry or low-stock alerts.
                    </td>
                  </tr>
                ) : (
                  alertBatches.map((b) => (
                    <tr
                      key={b.id}
                      onClick={() => setActiveRoute('inventory')}
                      className="hover:bg-light-surface-container-low transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 text-sm text-light-on-surface font-medium whitespace-nowrap">
                        {b.medicine}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                        {b.batchNo}
                      </td>
                      <td
                        className={`px-3 py-3 text-sm tabular-nums whitespace-nowrap ${
                          b.status === 'Expired' ? 'text-error font-medium' : 'text-light-on-surface'
                        }`}
                      >
                        {b.expiryDate}
                      </td>
                      <td className="px-3 py-3 text-sm text-light-on-surface tabular-nums text-right whitespace-nowrap">
                        {b.physical - b.reserved} {b.unitLabel}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          variant={
                            b.status === 'Expired' || b.status === 'Quarantined'
                              ? 'error'
                              : 'warning'
                          }
                          icon={
                            b.status === 'Expired' || b.status === 'Quarantined'
                              ? 'warning'
                              : b.status === 'Low Stock'
                              ? 'package'
                              : 'clock'
                          }
                          label={b.status}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>

        {/* Recent Orders Table */}
        <article className="xl:col-span-5 bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm flex flex-col">
          <header className="p-6 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <OrdersBagIcon size={28} />
              <div className="flex flex-col gap-0.5">
                <h2 className="text-xl font-semibold text-light-on-surface">Recent Orders</h2>
                <p className="text-[13px] text-light-on-surface-variant">Latest POS &amp; online store transactions</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveRoute('accounting')}
              className="text-[13px] font-semibold text-primary hover:text-primary-dark transition-colors"
            >
              View All
            </button>
          </header>

          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-[13px] font-medium text-light-on-surface-variant">
                    Order
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant">
                    Channel
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant text-right">
                    Total
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-[13px] font-medium text-light-on-surface-variant">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {state.orders.slice(0, 5).map((order) => (
                  <tr key={order.id} className="hover:bg-light-surface-container-low transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-light-on-surface font-medium whitespace-nowrap">
                      {order.id}
                    </td>
                    <td className="px-3 py-3 text-sm text-light-on-surface-variant whitespace-nowrap">
                      {order.channel}
                    </td>
                    <td className="px-3 py-3 text-sm text-light-on-surface tabular-nums text-right whitespace-nowrap">
                      {formatCurrency(order.total, currency)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        variant={
                          order.status === 'Completed' || order.status === 'Delivered'
                            ? 'success'
                            : order.status === 'In Transit' || order.status === 'Ready for Dispatch'
                            ? 'info'
                            : 'warning'
                        }
                        icon={
                          order.status === 'Completed' || order.status === 'Delivered'
                            ? 'check'
                            : order.status === 'In Transit'
                            ? 'truck'
                            : 'clock'
                        }
                        label={order.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </div>
  );
}
