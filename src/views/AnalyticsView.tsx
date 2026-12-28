import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  DownloadSimple as Download,
  ChartBar as BarChart3,
  Pulse as Activity,
  Check,
  Database,
} from '@phosphor-icons/react';
import { usePharmacy } from '../context/PharmacyContext';
import { StatusBadge } from '../components/UiPrimitives';
import {
  CashCoinsIcon,
  WarehouseStockIcon,
  ProfitTrendIcon,
  OrdersBagIcon,
} from '../components/ClinicalIcons';
import { downloadCsv, formatCurrency } from '../utils/format';
import { useLanguage } from '../utils/i18n';
import type { PharmacySettings } from '../types';

type ReportTab = 'pnl' | 'sales' | 'inventory' | 'purchases';
type PeriodKey = '30d' | 'q4' | 'ytd';
type ChartMode = 'bars' | 'curve';

const PERIOD_META: Record<
  PeriodKey,
  {
    label: string;
    factor: number;
    grossSales: number;
    returns: number;
    expDelta: string;
  }
> = {
  '30d': {
    label: 'Last 30 Days (Dec 2026)',
    factor: 1,
    grossSales: 324100,
    returns: 11620,
    expDelta: '+2.1% vs. Nov',
  },
  q4: {
    label: 'Q4 2026 (Oct – Dec)',
    factor: 2.85,
    grossSales: 923400,
    returns: 32832,
    expDelta: '+4.8% vs. Q3',
  },
  ytd: {
    label: 'Year to Date (2026)',
    factor: 10.6,
    grossSales: 3435200,
    returns: 122912,
    expDelta: '+11.4% YoY',
  },
};

const SIX_MONTH_PNL = [
  { month: 'Jul', sales: 248200, profit: 81900, expenses: 34100, sPct: 68, pPct: 24, ePct: 12 },
  { month: 'Aug', sales: 264500, profit: 87280, expenses: 35200, sPct: 73, pPct: 26, ePct: 13 },
  { month: 'Sep', sales: 258900, profit: 85430, expenses: 34900, sPct: 71, pPct: 25, ePct: 12 },
  { month: 'Oct', sales: 284100, profit: 95170, expenses: 36800, sPct: 81, pPct: 29, ePct: 14 },
  { month: 'Nov', sales: 296400, profit: 98100, expenses: 37500, sPct: 85, pPct: 31, ePct: 14 },
  { month: 'Dec', sales: 312480, profit: 106868, expenses: 38448, sPct: 92, pPct: 34, ePct: 15 },
];

const CATEGORY_PERF = [
  { name: 'Prescription Antibiotics', units: 3420, sales: 94180, margin: '36.4%', trend: '+14.2%', variant: 'success' as const, icon: 'up' as const },
  { name: 'Diabetes & Endocrine', units: 2180, sales: 78450, margin: '31.8%', trend: '+8.6%', variant: 'success' as const, icon: 'up' as const },
  { name: 'Cardiovascular Care', units: 1940, sales: 64920, margin: '33.5%', trend: '+1.4%', variant: 'info' as const, icon: 'flat' as const },
  { name: 'OTC Pain & Fever', units: 4890, sales: 42610, margin: '39.2%', trend: '-2.3%', variant: 'warning' as const, icon: 'down' as const },
];

const PAYMENT_MIX = [
  { id: 'card', label: 'Card / Gateway', pct: 48.2, color: '#087F65' },
  { id: 'cash', label: 'Cash & COD', pct: 25.8, color: '#436559' },
  { id: 'mobile', label: 'Telebirr / Mobile', pct: 16.0, color: '#2563EB' },
  { id: 'insurance', label: 'Insurance', pct: 10.0, color: '#D97706' },
];

function useAnimatedNumber(target: number, duration = 680): number {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (target - startVal) * eased;
      setDisplay(current);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration]);

  return display;
}

function MiniSparkline({
  values,
  color = '#087F65',
  animKey,
}: {
  values: number[];
  color?: string;
  animKey: string;
}) {
  const w = 96;
  const h = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 3 - ((v - min) / range) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const d = `M ${pts.join(' L ')}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-24 h-7 overflow-visible" aria-hidden="true">
      <path
        key={animKey}
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-svg-draw"
      />
    </svg>
  );
}

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = (prev.x + curr.x) / 2;
    d += ` C ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

export function AnalyticsView() {
  const { state, updateSettings, pushToast, isAdmin } = usePharmacy();
  const { t } = useLanguage();
  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [tab, setTab] = useState<ReportTab>('pnl');
  const [chartMode, setChartMode] = useState<ChartMode>('bars');
  const [dataMode, setDataMode] = useState<'live' | 'projected'>('live');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [hoveredPayment, setHoveredPayment] = useState<string | null>(null);

  // Analytics defaults to Ethiopian Birr (ETB) as requested, while letting admins persist it globally
  const [displayCurrency, setDisplayCurrency] = useState<PharmacySettings['currency']>('ETB');

  const meta = PERIOD_META[period];
  const branchShort = state.activeBranch.split('—')[0].trim();

  const productById = useMemo(() => {
    const map = new Map<string, (typeof state.products)[number]>();
    for (const p of state.products) map.set(p.id, p);
    return map;
  }, [state.products]);

  const liveMetrics = useMemo(() => {
    let grossSales = 0;
    let cogs = 0;
    let posTotal = 0;
    let onlineTotal = 0;
    const payTotals: Record<string, number> = { Card: 0, Cash: 0, Mobile: 0, Insurance: 0 };
    const catMap = new Map<string, { units: number; sales: number; cost: number }>();

    for (const order of state.orders) {
      grossSales += order.total;
      if (order.channel === 'Online') onlineTotal += order.total;
      else posTotal += order.total;

      const payKey = order.paymentMethod in payTotals ? order.paymentMethod : 'Card';
      payTotals[payKey] += order.total;

      for (const item of order.items) {
        const prod = productById.get(item.productId);
        const itemCost = (prod?.costPrice ?? item.unitPrice * 0.65) * item.qty;
        const itemSales = item.unitPrice * item.qty;
        cogs += itemCost;

        const catName = prod?.category ?? 'Other Items';
        const prev = catMap.get(catName) ?? { units: 0, sales: 0, cost: 0 };
        catMap.set(catName, {
          units: prev.units + item.qty,
          sales: prev.sales + itemSales,
          cost: prev.cost + itemCost,
        });
      }
    }

    const returnsTotal = state.stockReturns
      .filter((r) => r.type === 'Waste Write-Off' || r.type === 'Customer Refund')
      .reduce((sum, r) => sum + r.amount, 0);

    const netSales = Math.max(0, grossSales - returnsTotal);
    const grossProfit = netSales - cogs;
    const operatingExpenses = state.stockReturns
      .filter((r) => r.type === 'Waste Write-Off')
      .reduce((sum, r) => sum + r.amount, 0);
    const operatingProfit = grossProfit - operatingExpenses;

    const channelTotal = Math.max(1, posTotal + onlineTotal);
    const posPct = grossSales > 0 ? Math.round((posTotal / channelTotal) * 100) : 0;
    const onlinePct = grossSales > 0 ? 100 - posPct : 0;

    const paymentMix = [
      { id: 'card', label: 'Card / Gateway', color: '#087F65', raw: payTotals.Card },
      { id: 'cash', label: 'Cash & COD', color: '#436559', raw: payTotals.Cash },
      { id: 'mobile', label: 'Telebirr / Mobile', color: '#2563EB', raw: payTotals.Mobile },
      { id: 'insurance', label: 'Insurance', color: '#D97706', raw: payTotals.Insurance },
    ].map((pm) => ({
      id: pm.id,
      label: pm.label,
      color: pm.color,
      pct: grossSales > 0 ? Number(((pm.raw / grossSales) * 100).toFixed(1)) : 0,
    }));

    const categoryPerf = [...catMap.entries()]
      .map(([name, d]) => {
        const marginPct = d.sales > 0 ? ((d.sales - d.cost) / d.sales) * 100 : 0;
        return {
          name,
          units: d.units,
          sales: d.sales,
          margin: `${marginPct.toFixed(1)}%`,
          trend: marginPct >= 30 ? 'Healthy' : marginPct >= 15 ? 'Moderate' : 'Low',
          variant: (marginPct >= 30 ? 'success' : marginPct >= 15 ? 'info' : 'warning') as
            | 'success'
            | 'info'
            | 'warning',
          icon: (marginPct >= 30 ? 'up' : marginPct >= 15 ? 'flat' : 'down') as
            | 'up'
            | 'flat'
            | 'down',
        };
      })
      .sort((a, b) => b.sales - a.sales);

    return {
      grossSales,
      returnsTotal,
      netSales,
      cogs,
      grossProfit,
      operatingExpenses,
      operatingProfit,
      posTotal,
      onlineTotal,
      posPct,
      onlinePct,
      paymentMix,
      categoryPerf,
    };
  }, [state.orders, state.stockReturns, productById]);

  const extraSales = useMemo(() => {
    if (state.orders.length <= 4) return 0;
    return state.orders.slice(0, state.orders.length - 4).reduce((s, o) => s + o.total, 0);
  }, [state.orders]);

  const isLive = dataMode === 'live';
  const netSales = isLive ? liveMetrics.netSales : 312480 * meta.factor + extraSales;
  const cogs = isLive ? liveMetrics.cogs : 205611.85 * meta.factor + extraSales * 0.658;
  const grossProfit = isLive ? liveMetrics.grossProfit : netSales - cogs;
  const expenses = isLive ? liveMetrics.operatingExpenses : 38448 * meta.factor;
  const operatingProfit = isLive ? liveMetrics.operatingProfit : grossProfit - expenses;

  const activePaymentMix = isLive ? liveMetrics.paymentMix : PAYMENT_MIX;
  const activeCategoryPerf = isLive ? liveMetrics.categoryPerf : CATEGORY_PERF;
  const activePosPct = isLive ? liveMetrics.posPct : 64;
  const activeOnlinePct = isLive ? liveMetrics.onlinePct : 36;
  const activePosAmount = isLive ? liveMetrics.posTotal : netSales * 0.64;
  const activeOnlineAmount = isLive ? liveMetrics.onlineTotal : netSales * 0.36;

  const animNetSales = useAnimatedNumber(netSales);
  const animCogs = useAnimatedNumber(cogs);
  const animGrossProfit = useAnimatedNumber(grossProfit);
  const animOperatingProfit = useAnimatedNumber(operatingProfit);

  const animKey = `${dataMode}-${period}-${tab}-${displayCurrency}`;
  const maxCategorySales = Math.max(1, ...activeCategoryPerf.map((c) => c.sales));

  const formatCompact = (val: number) => formatCurrency(val, displayCurrency);

  const handleSetBirrDefault = () => {
    setDisplayCurrency('ETB');
    if (isAdmin && state.settings.currency !== 'ETB') {
      updateSettings({ ...state.settings, currency: 'ETB' });
      pushToast('Ethiopian Birr (ETB) set as pharmacy default currency.');
    } else {
      pushToast('Analytics set to Ethiopian Birr (ETB).', 'info');
    }
  };

  const handleExportMainCsv = () => {
    const factor = isLive ? 1 : meta.factor;
    downloadCsv(
      `nexpharma-${dataMode}-${tab}-${period}-${displayCurrency.toLowerCase()}.csv`,
      ['Category', 'Units', `Net Sales (${displayCurrency})`, 'Margin', 'Trend'],
      activeCategoryPerf.map((c) => [
        c.name,
        Math.round(c.units * factor),
        (c.sales * factor).toFixed(2),
        c.margin,
        c.trend,
      ])
    );
    pushToast(`Exported ${isLive ? 'Live DB' : PERIOD_META[period].label} CSV (${displayCurrency}).`);
  };

  const handleExportPdf = () => {
    pushToast('Opening print-ready PDF report preview...', 'info');
    window.setTimeout(() => window.print(), 250);
  };

  const downloadNamedReport = (title: string) => {
    if (title.includes('Expiry')) {
      downloadCsv(
        'fefo-batch-expiry-report.csv',
        ['Medicine', 'Batch', 'Supplier', 'Expiry', 'Physical', 'Reserved'],
        state.batches.map((b) => [b.medicine, b.batchNo, b.supplier, b.expiryDate, b.physical, b.reserved])
      );
    } else if (title.includes('Supplier')) {
      downloadCsv(
        'supplier-balances-report.csv',
        ['Supplier', 'Contact', `Balance Due (${displayCurrency})`, 'Active POs'],
        state.suppliers.map((s) => [s.name, s.contactName, s.balanceDue.toFixed(2), s.activeOrders])
      );
    } else {
      downloadCsv(
        `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${displayCurrency.toLowerCase()}.csv`,
        ['Metric', `Value (${displayCurrency})`],
        [
          ['Net Sales', netSales.toFixed(2)],
          ['COGS', cogs.toFixed(2)],
          ['Gross Profit', grossProfit.toFixed(2)],
          ['Operating Expenses', expenses.toFixed(2)],
          ['Operating Profit', operatingProfit.toFixed(2)],
        ]
      );
    }
    pushToast(`Downloaded ${title}.`);
  };

  // Precompute SVG curve points for Trend Curve mode
  const curveWidth = 600;
  const curveHeight = 190;
  const padX = 28;
  const padTop = 20;
  const padBottom = 22;
  const maxSalesVal = Math.max(...SIX_MONTH_PNL.map((m) => m.sales)) * 1.08;
  const salesPoints = SIX_MONTH_PNL.map((m, i) => ({
    x: padX + (i / (SIX_MONTH_PNL.length - 1)) * (curveWidth - padX * 2),
    y: padTop + (1 - m.sales / maxSalesVal) * (curveHeight - padTop - padBottom),
    m,
  }));
  const profitPoints = SIX_MONTH_PNL.map((m, i) => ({
    x: padX + (i / (SIX_MONTH_PNL.length - 1)) * (curveWidth - padX * 2),
    y: padTop + (1 - m.profit / maxSalesVal) * (curveHeight - padTop - padBottom),
    m,
  }));
  const salesLine = smoothPath(salesPoints);
  const profitLine = smoothPath(profitPoints);
  const salesArea = `${salesLine} L ${salesPoints[salesPoints.length - 1].x} ${curveHeight - padBottom} L ${salesPoints[0].x} ${curveHeight - padBottom} Z`;

  // Donut chart geometry (r = 42, circumference = 263.89)
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;
  const donutSegments = activePaymentMix.map((seg) => {
    const length = (seg.pct / 100) * circumference;
    const dashOffset = -runningOffset;
    runningOffset += length;
    return { ...seg, length, dashOffset };
  });

  const activeHoveredMonthData = SIX_MONTH_PNL.find((m) => m.month === hoveredMonth) ?? null;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Title & Export Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 animate-analytics-rise">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-light-on-surface">
              {t('analytics.title', 'Analytics & Reports')}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" aria-hidden="true" />
              {displayCurrency === 'ETB' ? 'Ethiopian Birr (Br)' : displayCurrency}
            </span>
          </div>
          <p className="text-sm text-light-on-surface-variant">
            {isLive
              ? `Live Firestore metrics across ${state.orders.length} order(s) and ${state.stockReturns.length} return/write-off record(s) for ${branchShort}.`
              : `Projected 6-month baseline blended with new sales for ${branchShort}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <div
            role="group"
            aria-label="Analytics Data Source"
            className="inline-flex items-center gap-1 bg-light-surface-container-low p-1 rounded-lg border border-light-outline-variant min-h-[44px]"
          >
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
                isLive
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              {t('analytics.liveDb', 'Live DB')}
            </button>
            <button
              type="button"
              onClick={() => setDataMode('projected')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
                !isLive
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              {t('analytics.projected', 'Projected H2')}
            </button>
          </div>

          {isAdmin && state.settings.currency !== 'ETB' && displayCurrency === 'ETB' ? (
            <button
              type="button"
              onClick={handleSetBirrDefault}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary transition-colors text-xs font-semibold whitespace-nowrap"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Save Br as App Default</span>
            </button>
          ) : null}

          <label htmlFor="currency-analytics-select" className="sr-only">
            Display Currency
          </label>
          <select
            id="currency-analytics-select"
            value={displayCurrency}
            onChange={(e) => setDisplayCurrency(e.target.value as PharmacySettings['currency'])}
            className="min-h-[44px] pl-3 pr-8 rounded-lg border border-light-outline-variant bg-light-surface text-[13px] font-semibold text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="ETB">ETB (Br)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>

          <label htmlFor="period-select" className="sr-only">
            Report Period
          </label>
          <select
            id="period-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodKey)}
            className="min-h-[44px] pl-3 pr-8 rounded-lg border border-light-outline-variant bg-light-surface text-[13px] font-medium text-light-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="30d">Last 30 Days (Dec 2026)</option>
            <option value="q4">Q4 2026 (Oct – Dec)</option>
            <option value="ytd">Year to Date (2026)</option>
          </select>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-sm font-semibold whitespace-nowrap"
          >
            <FileText className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={handleExportMainCsv}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark transition-colors text-sm font-semibold whitespace-nowrap"
          >
            <Download className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Report Category Tabs */}
      <div
        role="tablist"
        aria-label="Report Categories"
        className="flex flex-wrap items-center gap-2 border-b border-light-outline-variant pb-3 no-print animate-analytics-rise"
        style={{ animationDelay: '60ms' }}
      >
        {(
          [
            ['pnl', 'Profit & Loss'],
            ['sales', 'Sales & POS'],
            ['inventory', 'Inventory & Expiry'],
            ['purchases', 'Purchases & Suppliers'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-[42px] px-4 rounded-lg text-sm transition-all duration-200 whitespace-nowrap ${
              tab === id
                ? 'bg-primary-container text-on-primary-container font-semibold shadow-sm'
                : 'text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface font-medium'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Financial KPI Grid with Count-Up Numbers & Animated Sparklines */}
      <section aria-label="Financial Summary Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-4 items-stretch">
        {[
          {
            title: t('analytics.netSales', 'Net Sales'),
            value: animNetSales,
            sub: isLive
              ? `Gross ${formatCompact(liveMetrics.grossSales)} − ${formatCompact(liveMetrics.returnsTotal)} returns`
              : `Gross ${formatCompact(meta.grossSales)} − ${formatCompact(meta.returns)} returns`,
            subClass: 'text-primary',
            IconComp: CashCoinsIcon,
            spark: SIX_MONTH_PNL.map((m) => m.sales),
            sparkColor: '#087F65',
            delay: '80ms',
          },
          {
            title: t('analytics.cogs', 'Cost of Goods Sold'),
            value: animCogs,
            sub: isLive
              ? `${netSales > 0 ? ((cogs / netSales) * 100).toFixed(1) : '0.0'}% of net sales · live cost`
              : '65.8% of net sales · FEFO costed',
            subClass: 'text-light-on-surface-variant',
            IconComp: WarehouseStockIcon,
            spark: SIX_MONTH_PNL.map((m) => m.sales * 0.658),
            sparkColor: '#436559',
            delay: '140ms',
          },
          {
            title: t('analytics.grossProfit', 'Gross Profit'),
            value: animGrossProfit,
            sub: isLive
              ? `${netSales > 0 ? ((grossProfit / netSales) * 100).toFixed(1) : '0.0'}% live margin`
              : `34.2% margin (${meta.expDelta})`,
            subClass: 'text-primary',
            IconComp: ProfitTrendIcon,
            spark: SIX_MONTH_PNL.map((m) => m.profit),
            sparkColor: '#087F65',
            delay: '200ms',
          },
          {
            title: t('analytics.operatingProfit', 'Operating Profit'),
            value: animOperatingProfit,
            sub: isLive
              ? `After ${formatCompact(expenses)} waste write-offs`
              : `After ${formatCompact(expenses)} expenses`,
            subClass: 'text-light-on-surface-variant',
            IconComp: OrdersBagIcon,
            spark: SIX_MONTH_PNL.map((m) => m.profit - m.expenses),
            sparkColor: '#2563EB',
            delay: '260ms',
          },
        ].map(({ title, value, sub, subClass, IconComp, spark, sparkColor, delay }) => (
          <article
            key={title}
            className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-primary/40 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 flex flex-col justify-between gap-2.5 animate-analytics-rise group"
            style={{ animationDelay: delay }}
          >
            <header className="flex items-start justify-between gap-2">
              <h2 className="text-[13px] font-medium text-light-on-surface-variant">{title}</h2>
              <IconComp size={34} className="transition-transform duration-300 group-hover:scale-105" />
            </header>
            <div className="flex items-end justify-between gap-2">
              <p className="text-xl lg:text-2xl font-bold text-light-on-surface tabular-nums leading-tight">
                {formatCompact(value)}
              </p>
              <MiniSparkline values={spark} color={sparkColor} animKey={`${animKey}-${title}`} />
            </div>
            <p className={`text-[12px] tabular-nums ${subClass}`}>{sub}</p>
          </article>
        ))}
      </section>

      {/* Conditional Secondary Tab Tables or Main P&L Overview */}
      {tab === 'sales' ? (
        <section
          key="tab-sales"
          className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm animate-analytics-rise"
        >
          <header className="p-6 border-b border-light-outline-variant">
            <h2 className="text-xl font-semibold text-light-on-surface">All Recent Orders &amp; POS Ledger</h2>
            <p className="text-[13px] text-light-on-surface-variant">
              Live transactions recorded across POS counters and online storefront.
            </p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Order ID</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Channel</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Customer</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Payment</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Timestamp</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Total</th>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {state.orders.map((o, idx) => (
                  <tr
                    key={o.id}
                    className="hover:bg-light-surface-container-low transition-colors animate-fade-in-soft"
                    style={{ animationDelay: `${idx * 40}ms` }}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-medium">{o.id}</td>
                    <td className="px-3 py-3 text-sm text-light-on-surface-variant">{o.channel}</td>
                    <td className="px-3 py-3 text-sm">{o.customerName}</td>
                    <td className="px-3 py-3 text-sm text-light-on-surface-variant">{o.paymentMethod}</td>
                    <td className="px-3 py-3 text-xs text-light-on-surface-variant tabular-nums">{o.createdAt}</td>
                    <td className="px-3 py-3 text-sm font-semibold tabular-nums text-right">
                      {formatCompact(o.total)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        variant={
                          o.status === 'Completed' || o.status === 'Delivered'
                            ? 'success'
                            : o.status === 'In Transit' || o.status === 'Ready for Dispatch'
                            ? 'info'
                            : 'warning'
                        }
                        label={o.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'inventory' ? (
        <section
          key="tab-inventory"
          className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm animate-analytics-rise"
        >
          <header className="p-6 border-b border-light-outline-variant">
            <h2 className="text-xl font-semibold text-light-on-surface">FEFO Batch Valuation &amp; Expiry Schedule</h2>
            <p className="text-[13px] text-light-on-surface-variant">
              Batch-level cost valuation sorted chronologically by expiry date.
            </p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Medicine</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Batch</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Supplier</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Expiry</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Units</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Unit Cost</th>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Lot Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {[...state.batches]
                  .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
                  .map((b, idx) => (
                    <tr
                      key={b.id}
                      className="hover:bg-light-surface-container-low transition-colors animate-fade-in-soft"
                      style={{ animationDelay: `${idx * 35}ms` }}
                    >
                      <td className="px-4 py-3 text-sm font-medium">{b.medicine}</td>
                      <td className="px-3 py-3 font-mono text-xs text-light-on-surface-variant">{b.batchNo}</td>
                      <td className="px-3 py-3 text-sm text-light-on-surface-variant">{b.supplier}</td>
                      <td className="px-3 py-3 text-sm tabular-nums">{b.expiryDate}</td>
                      <td className="px-3 py-3 text-sm tabular-nums text-right">{b.physical}</td>
                      <td className="px-3 py-3 text-sm tabular-nums text-right">
                        {formatCompact(b.unitCost)}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold tabular-nums text-right">
                        {formatCompact(b.physical * b.unitCost)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'purchases' ? (
        <section
          key="tab-purchases"
          className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm animate-analytics-rise"
        >
          <header className="p-6 border-b border-light-outline-variant">
            <h2 className="text-xl font-semibold text-light-on-surface">Supplier Payables &amp; Purchase Summary</h2>
            <p className="text-[13px] text-light-on-surface-variant">
              Current balances owed and open replenishment orders by supplier.
            </p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Supplier</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant">Contact</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Lead Time</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Open POs</th>
                  <th className="px-3 py-3 text-[13px] font-medium text-light-on-surface-variant text-right">Balance Due</th>
                  <th className="px-4 py-3 text-[13px] font-medium text-light-on-surface-variant">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {state.suppliers.map((s, idx) => (
                  <tr
                    key={s.id}
                    className="hover:bg-light-surface-container-low transition-colors animate-fade-in-soft"
                    style={{ animationDelay: `${idx * 45}ms` }}
                  >
                    <td className="px-4 py-3 text-sm font-medium">{s.name}</td>
                    <td className="px-3 py-3 text-sm text-light-on-surface-variant">{s.contactName}</td>
                    <td className="px-3 py-3 text-sm tabular-nums text-right">{s.leadTimeDays} days</td>
                    <td className="px-3 py-3 text-sm tabular-nums text-right">{s.activeOrders}</td>
                    <td className="px-3 py-3 text-sm font-semibold tabular-nums text-right">
                      {formatCompact(s.balanceDue)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge variant="success" label={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          {/* Middle 12-Column Row: 6-Month P&L Chart (8 cols) + Channel & Payment Mix Donut (4 cols) */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <article
              className="xl:col-span-8 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4 animate-analytics-rise"
              style={{ animationDelay: '300ms' }}
            >
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="text-xl font-semibold text-light-on-surface">
                    6-Month Profit &amp; Loss Performance
                  </h2>
                  <p className="text-[13px] text-light-on-surface-variant">
                    Net sales, gross profit, and operating expenses (Jul – Dec 2026) in{' '}
                    {displayCurrency === 'ETB' ? 'Ethiopian Birr' : displayCurrency}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 bg-light-surface-container-low p-1 rounded-lg border border-light-outline-variant no-print">
                    <button
                      type="button"
                      onClick={() => setChartMode('bars')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                        chartMode === 'bars'
                          ? 'bg-light-surface text-primary shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                      Bars
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMode('curve')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                        chartMode === 'curve'
                          ? 'bg-light-surface text-primary shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                      Curve
                    </button>
                  </div>
                </div>
              </header>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-light-on-surface-variant">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-primary inline-block" />
                  Net Sales
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-primary-container border border-primary inline-block" />
                  Gross Profit
                </span>
                {chartMode === 'bars' ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-light-surface-container-high border border-light-outline inline-block" />
                    Expenses
                  </span>
                ) : null}
                {activeHoveredMonthData ? (
                  <span className="ml-auto font-mono text-[11px] px-2.5 py-1 rounded-full bg-light-on-surface text-white tabular-nums animate-fade-in-soft">
                    {activeHoveredMonthData.month}: {formatCompact(activeHoveredMonthData.sales)} sales ·{' '}
                    {formatCompact(activeHoveredMonthData.profit)} GP
                  </span>
                ) : null}
              </div>

              {chartMode === 'bars' ? (
                <div className="w-full pt-2">
                  <div className="grid grid-cols-6 gap-3 items-end h-56 pt-6 border-b border-light-outline-variant pb-2">
                    {SIX_MONTH_PNL.map((m, idx) => {
                      const isDec = m.month === 'Dec';
                      const isHovered = hoveredMonth === m.month;
                      const isDimmed = hoveredMonth !== null && !isHovered;
                      return (
                        <div
                          key={`${animKey}-bar-${m.month}`}
                          className={`flex flex-col items-center gap-2 h-full justify-end relative cursor-pointer transition-opacity duration-200 ${
                            isDimmed ? 'opacity-45' : 'opacity-100'
                          }`}
                          onMouseEnter={() => setHoveredMonth(m.month)}
                          onMouseLeave={() => setHoveredMonth(null)}
                        >
                          {isHovered ? (
                            <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-light-on-surface text-white text-[11px] rounded-lg px-2.5 py-1.5 shadow-xl whitespace-nowrap z-10 pointer-events-none tabular-nums animate-fade-in-soft">
                              <div className="font-semibold">{m.month} 2026</div>
                              <div>Sales: {formatCompact(m.sales)}</div>
                              <div className="text-primary-container">GP: {formatCompact(m.profit)}</div>
                              <div className="text-white/75">Exp: {formatCompact(m.expenses)}</div>
                            </div>
                          ) : null}
                          <div
                            className={`w-full max-w-[68px] flex items-end justify-center gap-1 h-44 transition-transform duration-200 ${
                              isHovered ? 'scale-105' : 'scale-100'
                            }`}
                          >
                            <div
                              className="w-3.5 bg-primary rounded-t-sm animate-bar-grow-y shadow-sm"
                              style={{ height: `${m.sPct}%`, animationDelay: `${idx * 70}ms` }}
                            />
                            <div
                              className="w-3.5 bg-primary-container border border-primary rounded-t-sm animate-bar-grow-y"
                              style={{ height: `${m.pPct}%`, animationDelay: `${idx * 70 + 60}ms` }}
                            />
                            <div
                              className="w-3.5 bg-light-surface-container-high border border-light-outline rounded-t-sm animate-bar-grow-y"
                              style={{ height: `${m.ePct}%`, animationDelay: `${idx * 70 + 120}ms` }}
                            />
                          </div>
                          <span
                            className={`text-xs tabular-nums transition-colors ${
                              isHovered || isDec
                                ? 'text-primary font-bold'
                                : 'text-light-on-surface-variant font-medium'
                            }`}
                          >
                            {m.month}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="w-full pt-2 animate-fade-in-soft">
                  <svg
                    key={`curve-${animKey}`}
                    viewBox={`0 0 ${curveWidth} ${curveHeight}`}
                    className="w-full h-56 overflow-visible"
                    role="img"
                    aria-label="6-month net sales and gross profit curve"
                  >
                    <defs>
                      <linearGradient id="salesFillGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#087F65" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#087F65" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>
                    {/* Subtle Horizontal Grid Lines */}
                    {[0.25, 0.5, 0.75, 1].map((g) => {
                      const y = padTop + g * (curveHeight - padTop - padBottom);
                      return (
                        <line
                          key={g}
                          x1={padX}
                          y1={y}
                          x2={curveWidth - padX}
                          y2={y}
                          stroke="#E2E8E6"
                          strokeDasharray="4 4"
                        />
                      );
                    })}

                    <path d={salesArea} fill="url(#salesFillGrad)" className="animate-fade-in-soft" />
                    <path
                      d={salesLine}
                      fill="none"
                      stroke="#087F65"
                      strokeWidth="3"
                      strokeLinecap="round"
                      className="animate-svg-draw"
                    />
                    <path
                      d={profitLine}
                      fill="none"
                      stroke="#436559"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                      strokeLinecap="round"
                      className="animate-svg-draw"
                      style={{ animationDelay: '180ms' }}
                    />

                    {salesPoints.map((pt, i) => {
                      const pPt = profitPoints[i];
                      const active = hoveredMonth === pt.m.month;
                      return (
                        <g
                          key={pt.m.month}
                          onMouseEnter={() => setHoveredMonth(pt.m.month)}
                          onMouseLeave={() => setHoveredMonth(null)}
                          className="cursor-pointer"
                        >
                          {active ? (
                            <line
                              x1={pt.x}
                              y1={padTop}
                              x2={pt.x}
                              y2={curveHeight - padBottom}
                              stroke="#087F65"
                              strokeOpacity="0.35"
                              strokeWidth="1.5"
                            />
                          ) : null}
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={active ? 6.5 : 4.5}
                            fill="#FFFFFF"
                            stroke="#087F65"
                            strokeWidth="2.5"
                            className="transition-all duration-200"
                          />
                          <circle
                            cx={pPt.x}
                            cy={pPt.y}
                            r={active ? 5.5 : 3.5}
                            fill="#E0F5ED"
                            stroke="#436559"
                            strokeWidth="2"
                            className="transition-all duration-200"
                          />
                          <rect
                            x={pt.x - 36}
                            y={padTop}
                            width={72}
                            height={curveHeight - padTop}
                            fill="transparent"
                          />
                          <text
                            x={pt.x}
                            y={curveHeight - 4}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight={active || pt.m.month === 'Dec' ? 700 : 500}
                            fill={active || pt.m.month === 'Dec' ? '#087F65' : '#526C65'}
                          >
                            {pt.m.month}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-light-outline-variant/60">
                <span className="text-[13px] text-light-on-surface-variant tabular-nums">
                  H2 Total: {formatCompact(1664580 + extraSales)} Net Sales ·{' '}
                  {formatCompact(554748 + extraSales * 0.342)} Gross Profit
                </span>
                <span className="text-xs font-semibold text-primary tabular-nums">Avg Net Margin 20.3%</span>
              </div>
            </article>

            {/* Channel & Payment Breakdown with Animated Donut */}
            <article
              className="xl:col-span-4 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-5 animate-analytics-rise"
              style={{ animationDelay: '360ms' }}
            >
              <header className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold text-light-on-surface">Channel &amp; Payment Mix</h2>
                <p className="text-[13px] text-light-on-surface-variant">
                  Share of {formatCompact(netSales)} net sales
                </p>
              </header>

              {/* Animated SVG Donut */}
              <div className="flex items-center justify-center py-1">
                <div className="relative w-36 h-36">
                  <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90" aria-hidden="true">
                    <circle
                      cx="55"
                      cy="55"
                      r={radius}
                      fill="none"
                      stroke="#ECF2F0"
                      strokeWidth="12"
                    />
                    {donutSegments.map((seg, i) => {
                      const isActive = hoveredPayment === seg.id;
                      const isDimmed = hoveredPayment !== null && !isActive;
                      return (
                        <circle
                          key={`${animKey}-donut-${seg.id}`}
                          cx="55"
                          cy="55"
                          r={radius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={isActive ? 15 : 12}
                          strokeDasharray={`${seg.length} ${circumference}`}
                          strokeDashoffset={seg.dashOffset}
                          strokeLinecap="butt"
                          onMouseEnter={() => setHoveredPayment(seg.id)}
                          onMouseLeave={() => setHoveredPayment(null)}
                          className="cursor-pointer transition-all duration-300 animate-donut-sweep"
                          style={{
                            animationDelay: `${i * 110}ms`,
                            opacity: isDimmed ? 0.35 : 1,
                          }}
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-light-on-surface-variant">
                      {hoveredPayment
                        ? activePaymentMix.find((p) => p.id === hoveredPayment)?.label.split(' ')[0]
                        : 'Total Mix'}
                    </span>
                    <span className="text-lg font-bold text-light-on-surface tabular-nums">
                      {hoveredPayment
                        ? `${activePaymentMix.find((p) => p.id === hoveredPayment)?.pct ?? 0}%`
                        : '100%'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Channel Bars */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-medium text-light-on-surface">In-Store POS</span>
                    <span className="text-light-on-surface tabular-nums">
                      {formatCompact(activePosAmount)} · {activePosPct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      key={`${animKey}-posbar`}
                      className="h-full bg-primary rounded-full animate-bar-grow-x"
                      style={{ width: `${activePosPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-medium text-light-on-surface">Online Store &amp; Delivery</span>
                    <span className="text-light-on-surface tabular-nums">
                      {formatCompact(activeOnlineAmount)} · {activeOnlinePct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      key={`${animKey}-onlbar`}
                      className="h-full bg-secondary rounded-full animate-bar-grow-x"
                      style={{ width: `${activeOnlinePct}%`, animationDelay: '120ms' }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-light-outline-variant grid grid-cols-2 gap-2">
                {activePaymentMix.map((pm) => {
                  const active = hoveredPayment === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onMouseEnter={() => setHoveredPayment(pm.id)}
                      onMouseLeave={() => setHoveredPayment(null)}
                      className={`p-2.5 rounded-lg border text-left transition-all duration-200 flex flex-col ${
                        active
                          ? 'bg-primary-container/50 border-primary shadow-sm scale-[1.02]'
                          : 'bg-light-surface-container-low border-light-outline-variant hover:border-primary/40'
                      }`}
                    >
                      <span className="text-xs text-light-on-surface-variant flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: pm.color }}
                          aria-hidden="true"
                        />
                        {pm.label}
                      </span>
                      <span className="text-base font-semibold text-light-on-surface tabular-nums">
                        {pm.pct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </article>
          </section>

          {/* Bottom 12-Column Row: Category Performance (7 cols) + Generated Reports (5 cols) */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <article
              className="xl:col-span-7 bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm flex flex-col animate-analytics-rise"
              style={{ animationDelay: '420ms' }}
            >
              <header className="p-6 border-b border-light-outline-variant">
                <h2 className="text-xl font-semibold text-light-on-surface">Category Sales &amp; Margin</h2>
                <p className="text-[13px] text-light-on-surface-variant">
                  Top medicine and healthcare categories ranked by net sales ({displayCurrency})
                </p>
              </header>

              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-4 py-2.5 text-[13px] font-medium text-light-on-surface-variant">Category</th>
                      <th className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant text-right">Units</th>
                      <th className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant text-right">Net Sales</th>
                      <th className="px-3 py-2.5 text-[13px] font-medium text-light-on-surface-variant text-right">Margin</th>
                      <th className="px-4 py-2.5 text-[13px] font-medium text-light-on-surface-variant">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {activeCategoryPerf.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-sm text-light-on-surface-variant"
                        >
                          No completed orders recorded yet in the live database. Complete a POS sale or switch to Projected H2.
                        </td>
                      </tr>
                    ) : (
                      activeCategoryPerf.map((c, idx) => {
                        const sharePct = Math.round((c.sales / maxCategorySales) * 100);
                        const factor = isLive ? 1 : meta.factor;
                        return (
                          <tr
                            key={c.name}
                            className="hover:bg-light-surface-container-low transition-colors animate-fade-in-soft"
                            style={{ animationDelay: `${idx * 65}ms` }}
                          >
                            <td className="px-4 py-3">
                              <div className="flex flex-col gap-1.5">
                                <span className="text-sm font-medium text-light-on-surface">{c.name}</span>
                                <div className="w-36 h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                                  <div
                                    key={`${animKey}-cat-${c.name}`}
                                    className="h-full bg-primary rounded-full animate-bar-grow-x"
                                    style={{
                                      width: `${sharePct}%`,
                                      animationDelay: `${idx * 90}ms`,
                                    }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-sm text-light-on-surface tabular-nums text-right">
                              {Math.round(c.units * factor).toLocaleString()}
                            </td>
                            <td className="px-3 py-3 text-sm font-semibold text-light-on-surface tabular-nums text-right">
                              {formatCompact(c.sales * factor)}
                            </td>
                            <td className="px-3 py-3 text-sm text-light-on-surface tabular-nums text-right">{c.margin}</td>
                            <td className="px-4 py-3">
                              <StatusBadge variant={c.variant} icon={c.icon} label={c.trend} />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            {/* Downloadable System Reports */}
            <article
              className="xl:col-span-5 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4 animate-analytics-rise"
              style={{ animationDelay: '480ms' }}
            >
              <header className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold text-light-on-surface">Generated Reports</h2>
                <p className="text-[13px] text-light-on-surface-variant">
                  Audit-ready statements &amp; scheduled ledger exports
                </p>
              </header>

              <ul className="flex flex-col divide-y divide-light-outline-variant">
                {[
                  { title: 'Profit & Loss Statement', meta: `Dec 2026 · ${displayCurrency} PDF & CSV` },
                  { title: 'FEFO Batch Expiry & Write-Offs', meta: `Updated today 14:30 · ${state.batches.length} batches` },
                  {
                    title: 'Supplier Balances & Purchases',
                    meta: `${state.suppliers.length} active suppliers · ${formatCompact(
                      state.suppliers.reduce((sum, s) => sum + s.balanceDue, 0)
                    )} due`,
                  },
                  { title: 'Cashier Shift Reconciliation', meta: `Shifts #11–#${state.shiftNumber} · Zero variance` },
                ].map((report) => (
                  <li key={report.title} className="py-3 flex items-center justify-between gap-3 group">
                    <div className="flex flex-col">
                      <span className="text-[13px] font-medium text-light-on-surface group-hover:text-primary transition-colors">
                        {report.title}
                      </span>
                      <span className="text-[13px] text-light-on-surface-variant tabular-nums">{report.meta}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadNamedReport(report.title)}
                      aria-label={`Download ${report.title}`}
                      className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-light-surface-container-low text-primary border border-light-outline-variant hover:bg-primary hover:text-on-primary transition-all duration-200 hover:scale-105 shrink-0"
                    >
                      <Download className="w-[18px] h-[18px]" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
