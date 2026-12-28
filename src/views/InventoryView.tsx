import React, { useMemo, useState } from 'react';
import {
  ShieldWarning,
  ShieldCheck,
  Plus,
  DownloadSimple,
  MagnifyingGlass,
  ArrowsLeftRight,
  ArrowsDownUp,
} from '@phosphor-icons/react';
import {
  WarehouseStockIcon,
  ExpiryHourglassIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  CashCoinsMutedIcon,
  VelocityTimerIcon,
} from '../components/ClinicalIcons';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal } from '../components/UiPrimitives';
import type { Batch, BranchName } from '../types';
import {
  daysUntil,
  downloadCsv,
  formatCurrency,
  getBatchAvailable,
  getBatchStatus,
} from '../utils/format';

type BatchFilter = 'all' | 'expiring' | 'slow' | 'quarantined';

const BRANCHES: BranchName[] = [
  'Main Branch — Downtown',
  'Northside Clinic Branch',
  'Westgate Express',
];

interface EnrichedBatch extends Batch {
  avail: number;
  status: ReturnType<typeof getBatchStatus>;
  daysLeft: number;
  supplyDays: number;
  isSlowMover: boolean;
  isAtRisk: boolean;
  value: number;
  sku: string;
}

function estimateDaysOfSupply(batch: Batch, avail: number): number {
  if (avail <= 0) return 0;
  // Estimate daily burn rate from reorder threshold (assuming ~14-day safety buffer)
  const dailyBurn = Math.max(0.8, batch.reorderThreshold / 14);
  return Math.round(avail / dailyBurn);
}

function formatExpiryShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatShortBr(val: number, currency: string): string {
  const sym = currency === 'ETB' ? 'Br ' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  return `${sym}${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatCompactBr(val: number, currency: string): string {
  const sym = currency === 'ETB' ? 'Br ' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  if (val >= 1000) return `${sym}${(val / 1000).toFixed(1)}k`;
  return `${sym}${Math.round(val)}`;
}

export function InventoryView() {
  const {
    state,
    globalSearch,
    receiveGoods,
    transferBranchStock,
    toggleQuarantineBatch,
    adjustBatchQuantity,
    setActiveRoute,
    pushToast,
  } = usePharmacy();

  const [filter, setFilter] = useState<BatchFilter>('all');
  const [tableSearch, setTableSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [hoveredBucket, setHoveredBucket] = useState<string | null>(null);
  const [hoveredDot, setHoveredDot] = useState<EnrichedBatch | null>(null);

  // Receive Goods Form
  const [rxProductId, setRxProductId] = useState(state.products[0]?.id ?? '');
  const [rxBatchNo, setRxBatchNo] = useState('AMX-2725');
  const [rxSupplier, setRxSupplier] = useState('Apex Generics');
  const [rxExpiry, setRxExpiry] = useState('2028-08-15');
  const [rxQty, setRxQty] = useState(120);
  const [rxCost, setRxCost] = useState(11.4);

  // Transfer Form
  const eligibleBatches = useMemo(
    () => state.batches.filter((b) => getBatchAvailable(b) > 0),
    [state.batches]
  );
  const [trBatchId, setTrBatchId] = useState(eligibleBatches[0]?.id ?? '');
  const [trTargetBranch, setTrTargetBranch] = useState<BranchName>('Northside Clinic Branch');
  const [trQty, setTrQty] = useState(20);

  const productSkuMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of state.products) {
      map.set(p.id, p.sku);
    }
    return map;
  }, [state.products]);

  const expiryWindow = state.settings.expiryWindowDays || 30;
  const currency = state.settings.currency;

  const enriched: EnrichedBatch[] = useMemo(
    () =>
      state.batches.map((b) => {
        const avail = getBatchAvailable(b);
        const daysLeft = daysUntil(b.expiryDate);
        const status = getBatchStatus(b, expiryWindow);
        const supplyDays = estimateDaysOfSupply(b, avail);
        const isSlowMover = avail > 0 && daysLeft >= 0 && daysLeft <= 90 && supplyDays >= 50;
        const isAtRisk = status === 'Expired' || status === 'Quarantined' || isSlowMover || (daysLeft >= 0 && daysLeft <= 30);
        const value = Math.max(0, b.physical - b.reserved) * b.unitCost;
        return {
          ...b,
          avail,
          daysLeft,
          status,
          supplyDays,
          isSlowMover,
          isAtRisk,
          value,
          sku: productSkuMap.get(b.productId) ?? b.productId.toUpperCase(),
        };
      }),
    [state.batches, expiryWindow, productSkuMap]
  );

  // Live KPI metrics
  const kpis = useMemo(() => {
    const activeBatches = enriched.filter((b) => b.status !== 'Expired' && b.status !== 'Quarantined');
    const activeValue = activeBatches.reduce((s, b) => s + b.value, 0);
    const activeUnits = activeBatches.reduce((s, b) => s + b.avail, 0);

    const expiringSoon = enriched.filter(
      (b) => b.status !== 'Quarantined' && b.daysLeft >= 0 && b.daysLeft <= 30
    );
    const expiringValue = expiringSoon.reduce((s, b) => s + b.value, 0);

    const expiredOrQuar = enriched.filter((b) => b.status === 'Expired' || b.status === 'Quarantined');
    const expiredValue = expiredOrQuar.reduce((s, b) => s + b.physical * b.unitCost, 0);

    const totalPhysical = enriched.reduce((s, b) => s + b.physical, 0);
    const compliantUnits = activeBatches.reduce((s, b) => s + b.physical, 0);
    const complianceRate =
      totalPhysical > 0 ? Math.min(100, (compliantUnits / totalPhysical) * 100) : 100;

    return {
      activeValue,
      activeUnits,
      skuCount: state.products.length,
      expiringCount: expiringSoon.length,
      expiringValue,
      expiredCount: expiredOrQuar.length,
      expiredValue,
      complianceRate,
      slowMoverCount: enriched.filter((b) => b.isSlowMover).length,
    };
  }, [enriched, state.products.length]);

  // Expiration Horizon Bar Chart Data
  const horizonBuckets = useMemo(() => {
    const defs = [
      { id: 'expired', label: 'Expired', color: '#D64545', filterTarget: 'quarantined' as BatchFilter, match: (b: EnrichedBatch) => b.daysLeft < 0 || b.quarantined },
      { id: '0-30', label: '0–30 Days', color: '#EE9322', filterTarget: 'expiring' as BatchFilter, match: (b: EnrichedBatch) => !b.quarantined && b.daysLeft >= 0 && b.daysLeft <= 30 },
      { id: '31-60', label: '31–60 Days', color: '#F0C946', filterTarget: 'expiring' as BatchFilter, match: (b: EnrichedBatch) => !b.quarantined && b.daysLeft > 30 && b.daysLeft <= 60 },
      { id: '61-90', label: '61–90 Days', color: '#8FC8B3', filterTarget: 'slow' as BatchFilter, match: (b: EnrichedBatch) => !b.quarantined && b.daysLeft > 60 && b.daysLeft <= 90 },
      { id: '90+', label: '90+ Days', color: '#0B875B', filterTarget: 'all' as BatchFilter, match: (b: EnrichedBatch) => !b.quarantined && b.daysLeft > 90 },
    ];
    const items = defs.map((d) => {
      const matched = enriched.filter(d.match);
      const value = matched.reduce((s, b) => s + Math.max(0, b.physical) * b.unitCost, 0);
      return { ...d, value, count: matched.length };
    });
    const maxVal = Math.max(1, ...items.map((i) => i.value));
    return { items, maxVal };
  }, [enriched]);

  // Filtered rows for Priority FEFO Batches Table
  const filtered = useMemo(() => {
    const q = (tableSearch.trim() || globalSearch.trim()).toLowerCase();
    return enriched
      .filter((b) => {
        if (filter === 'expiring' && (b.quarantined || b.daysLeft < 0 || b.daysLeft > 60)) return false;
        if (filter === 'slow' && !b.isSlowMover) return false;
        if (filter === 'quarantined' && b.status !== 'Expired' && b.status !== 'Quarantined') return false;
        if (q) {
          return (
            b.medicine.toLowerCase().includes(q) ||
            b.sku.toLowerCase().includes(q) ||
            b.batchNo.toLowerCase().includes(q) ||
            b.supplier.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) =>
        sortAsc ? a.expiryDate.localeCompare(b.expiryDate) : b.expiryDate.localeCompare(a.expiryDate)
      );
  }, [enriched, filter, tableSearch, globalSearch, sortAsc]);

  const activeBatch = useMemo(
    () => enriched.find((b) => b.id === selectedBatchId) ?? null,
    [enriched, selectedBatchId]
  );

  // Scatter chart points (active non-quarantined batches clamped cleanly to chart axes)
  const scatterPoints = useMemo(
    () =>
      enriched
        .filter((b) => !b.quarantined && b.daysLeft >= 0)
        .map((b) => ({
          batch: b,
          xDays: Math.min(176, Math.max(8, b.daysLeft)),
          ySupply: Math.min(146, Math.max(8, b.supplyDays)),
        })),
    [enriched]
  );

  const handleReceiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxBatchNo.trim() || rxQty <= 0) return;
    receiveGoods({
      productId: rxProductId,
      batchNo: rxBatchNo,
      supplier: rxSupplier,
      expiryDate: rxExpiry,
      qty: Number(rxQty),
      unitCost: Number(rxCost),
      branch: state.activeBranch,
    });
    setReceiveOpen(false);
    setRxBatchNo(`LOT-${Math.floor(2700 + Math.random() * 900)}`);
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = transferBranchStock({
      batchId: trBatchId || eligibleBatches[0]?.id,
      targetBranch: trTargetBranch,
      qty: Number(trQty),
    });
    if (ok) setTransferOpen(false);
  };

  const handleExportReport = () => {
    downloadCsv(
      'nexpharma-fefo-inventory-report.csv',
      ['Medicine', 'SKU', 'Batch No', 'Supplier', 'Branch', 'Expiry Date', 'Days Left', 'Qty Available', 'Unit Cost', 'Batch Value', 'Status'],
      enriched.map((b) => [
        b.medicine,
        b.sku,
        b.batchNo,
        b.supplier,
        b.branch,
        b.expiryDate,
        b.daysLeft,
        b.avail,
        b.unitCost.toFixed(2),
        b.value.toFixed(2),
        b.status,
      ])
    );
    pushToast('FEFO inventory report exported.');
  };

  const handleRecommendedAction = (e: React.MouseEvent, batch: EnrichedBatch) => {
    e.stopPropagation();
    if (batch.status === 'Expired' || batch.status === 'Quarantined') {
      toggleQuarantineBatch(batch.id);
      return;
    }
    if (batch.daysLeft <= 20) {
      pushToast(`20% FEFO markdown flagged for ${batch.batchNo}. Open POS to apply.`);
      setActiveRoute('pos');
      return;
    }
    if (batch.daysLeft <= 45) {
      setTrBatchId(batch.id);
      setTransferOpen(true);
      return;
    }
    if (batch.isSlowMover) {
      pushToast(`Marked ${batch.medicine} (${batch.batchNo}) for POS promotion.`);
      setActiveRoute('pos');
      return;
    }
    setSelectedBatchId(batch.id);
  };

  const getRecommendedAction = (batch: EnrichedBatch): { label: string; style: string } => {
    if (batch.quarantined) {
      return {
        label: 'Restore Stock',
        style: 'bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container',
      };
    }
    if (batch.status === 'Expired') {
      return {
        label: 'Quarantine Batch',
        style: 'bg-error text-on-error hover:opacity-90',
      };
    }
    if (batch.daysLeft <= 20) {
      return {
        label: 'Apply 20% Discount',
        style: 'bg-[#EE9322] text-white hover:bg-[#D97D12]',
      };
    }
    if (batch.daysLeft <= 45) {
      return {
        label: 'Transfer Branch',
        style: 'bg-light-surface border border-light-outline-variant text-light-on-surface hover:border-primary/40',
      };
    }
    if (batch.isSlowMover) {
      return {
        label: 'Promote POS Sale',
        style: 'bg-light-surface border border-light-outline-variant text-light-on-surface hover:border-primary/40',
      };
    }
    return {
      label: 'Check Stock Level',
      style: 'bg-light-surface border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface',
    };
  };

  // Scatter SVG geometry constants
  const scW = 460;
  const scH = 210;
  const padL = 46;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = scW - padL - padR;
  const plotH = scH - padT - padB;
  const toX = (days: number) => padL + (days / 180) * plotW;
  const toY = (supply: number) => padT + plotH - (supply / 150) * plotH;

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-[28px] lg:text-[30px] leading-tight font-bold tracking-tight text-light-on-surface">
            Inventory &amp; Batches
          </h1>
          <p className="text-sm text-light-on-surface-variant">
            FEFO batch expiration tracking, stock velocity risk, and active lot management.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setReceiveOpen(true)}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-dark transition-colors text-[13px] font-semibold whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" weight="bold" aria-hidden="true" />
            <span>Add New Batch</span>
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container transition-colors text-[13px] font-semibold whitespace-nowrap"
          >
            <DownloadSimple className="w-4 h-4" aria-hidden="true" />
            <span>Export FEFO Report</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <section aria-label="Inventory Summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        <article className="h-full bg-light-surface border border-light-outline-variant hover:border-teal-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Total Active Stock Value</h2>
            <WarehouseStockIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {formatCurrency(kpis.activeValue, currency)}
            </p>
            <p className="text-[13px] text-light-on-surface-variant tabular-nums">
              {kpis.skuCount.toLocaleString()} SKUs · {kpis.activeUnits.toLocaleString()} units
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface border border-light-outline-variant hover:border-amber-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Expiring &lt; 30 Days</h2>
            <ExpiryHourglassIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {formatCurrency(kpis.expiringValue, currency)}
            </p>
            <p className="text-[13px] text-[#B86E08] font-medium tabular-nums">
              {kpis.expiringCount} {kpis.expiringCount === 1 ? 'batch requires' : 'batches require'} urgent action
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface border border-light-outline-variant hover:border-red-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Expired Stock (Quarantine)</h2>
            <ShieldAlertIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-error tabular-nums tracking-tight">
              {formatCurrency(kpis.expiredValue, currency)}
            </p>
            <p className="text-[13px] text-light-on-surface-variant tabular-nums">
              {kpis.expiredCount} {kpis.expiredCount === 1 ? 'batch' : 'batches'} pending disposal
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface border border-light-outline-variant hover:border-emerald-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-start justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">FEFO Compliance Rate</h2>
            <ShieldCheckIcon size={36} className="group-hover:scale-105 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {kpis.complianceRate.toFixed(1)}%
            </p>
            <p className="text-[13px] text-primary font-medium tabular-nums">
              {state.settings.enforceFefo ? 'Auto-FEFO dispatch enabled' : 'Manual allocation mode'}
            </p>
          </div>
        </article>
      </section>

      {/* 2-Column Analytics Row */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left: Stock Value by Expiration Horizon */}
        <article className="xl:col-span-7 bg-light-surface border border-light-outline-variant rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col justify-between gap-4 min-w-0">
          <header className="flex items-start gap-3">
            <CashCoinsMutedIcon size={28} className="mt-0.5" />
            <div className="flex flex-col gap-0.5 min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-light-on-surface leading-snug">
                Stock Value by Expiration Horizon
              </h2>
              <p className="text-xs sm:text-[13px] text-light-on-surface-variant">
                Financial risk segmented by batch expiration window — tap a bar to filter
              </p>
            </div>
          </header>

          <div className="grid grid-cols-5 gap-1.5 sm:gap-3 items-end pt-4 pb-1 h-[200px] sm:h-[210px]">
            {horizonBuckets.items.map((bucket) => {
              const pct = bucket.value > 0 ? Math.max(8, Math.round((bucket.value / horizonBuckets.maxVal) * 100)) : 4;
              const isHover = hoveredBucket === bucket.id;
              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() => setFilter(bucket.filterTarget)}
                  onMouseEnter={() => setHoveredBucket(bucket.id)}
                  onMouseLeave={() => setHoveredBucket(null)}
                  className="flex flex-col items-center justify-end h-full gap-1.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg min-w-0"
                  title={`${bucket.label}: ${formatCurrency(bucket.value, currency)} (${bucket.count} batches)`}
                >
                  <span className="text-[10px] sm:text-[11px] font-semibold text-light-on-surface tabular-nums whitespace-nowrap">
                    <span className="sm:hidden">{formatCompactBr(bucket.value, currency)}</span>
                    <span className="hidden sm:inline">{formatShortBr(bucket.value, currency)}</span>
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center max-w-[96px]">
                    <div
                      className={`w-full rounded-t-md transition-all duration-200 animate-bar-grow-y ${
                        isHover ? 'opacity-90 brightness-95' : ''
                      }`}
                      style={{
                        height: `${pct}%`,
                        backgroundColor: bucket.color,
                      }}
                    />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-medium text-light-on-surface-variant group-hover:text-light-on-surface whitespace-nowrap pt-1 border-t border-light-outline-variant w-full text-center truncate">
                    {bucket.label.replace(' Days', 'd')}
                  </span>
                </button>
              );
            })}
          </div>
        </article>

        {/* Right: Batch Velocity vs. Days to Expiry Scatter Plot */}
        <article className="xl:col-span-5 bg-light-surface border border-light-outline-variant rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col justify-between gap-3 min-w-0">
          <header className="flex items-start gap-3">
            <VelocityTimerIcon size={28} className="mt-0.5" />
            <div className="flex flex-col gap-0.5 min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-light-on-surface leading-snug">
                Batch Velocity vs. Days to Expiry
              </h2>
              <p className="text-xs sm:text-[13px] text-light-on-surface-variant">
                Days of supply remaining vs. days until expiration
              </p>
            </div>
          </header>

          <div className="relative w-full overflow-x-auto scrollbar-subtle -mx-1 px-1">
            <svg
              viewBox={`0 0 ${scW} ${scH}`}
              className="w-full min-w-[380px] sm:min-w-0 h-[200px] sm:h-[210px] overflow-visible"
              role="img"
              aria-label="Scatter chart comparing batch days of supply remaining against days until expiration"
            >
              {/* Horizontal grid lines */}
              {[0, 50, 100, 150].map((val) => (
                <g key={`yg-${val}`}>
                  <line
                    x1={padL}
                    x2={scW - padR}
                    y1={toY(val)}
                    y2={toY(val)}
                    stroke="#E4EAE7"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={toY(val) + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#5A6F68"
                  >
                    {val} days
                  </text>
                </g>
              ))}

              {/* Vertical grid lines */}
              {[0, 30, 60, 90, 120, 150, 180].map((val) => (
                <g key={`xg-${val}`}>
                  <line
                    x1={toX(val)}
                    x2={toX(val)}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="#EEF2F0"
                    strokeWidth="1"
                  />
                  <text
                    x={toX(val)}
                    y={padT + plotH + 16}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#5A6F68"
                  >
                    {val}d
                  </text>
                </g>
              ))}

              {/* Shaded At-Risk Slow Mover Zone (0-90 days expiry, 50-150 days supply) */}
              <rect
                x={toX(0)}
                y={toY(150)}
                width={toX(90) - toX(0)}
                height={toY(50) - toY(150)}
                fill="#FEF3DF"
                fillOpacity="0.65"
                stroke="#E5A249"
                strokeWidth="1"
                strokeDasharray="4 3"
              />
              <text
                x={toX(8)}
                y={toY(134)}
                fontSize="11"
                fontWeight="600"
                fill="#A85D0A"
              >
                At-Risk Slow Mover Zone
              </text>

              {/* Inline Legend box */}
              <g transform={`translate(${scW - padR - 84}, ${padT + 4})`}>
                <rect width="80" height="38" rx="6" fill="#FFFFFF" stroke="#E4EAE7" strokeWidth="1" />
                <circle cx="12" cy="13" r="3.5" fill="#0B875B" />
                <text x="21" y="16.5" fontSize="10" fontWeight="500" fill="#142621">Low Risk</text>
                <circle cx="12" cy="27" r="3.5" fill="#D9534F" />
                <text x="21" y="30.5" fontSize="10" fontWeight="500" fill="#142621">At Risk</text>
              </g>

              {/* Scatter data points */}
              {scatterPoints.map(({ batch, xDays, ySupply }) => {
                const isActive = hoveredDot?.id === batch.id;
                const fill = batch.isAtRisk ? '#D9534F' : '#0B875B';
                return (
                  <circle
                    key={batch.id}
                    cx={toX(xDays)}
                    cy={toY(ySupply)}
                    r={isActive ? 6.5 : 4.5}
                    fill={fill}
                    fillOpacity={isActive ? 1 : 0.88}
                    stroke="#FFFFFF"
                    strokeWidth={isActive ? 2 : 1.5}
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setHoveredDot(batch)}
                    onMouseLeave={() => setHoveredDot(null)}
                    onClick={() => setSelectedBatchId(batch.id)}
                  />
                );
              })}

              {/* X-axis title */}
              <text
                x={padL + plotW / 2}
                y={scH - 2}
                textAnchor="middle"
                fontSize="10"
                fill="#5A6F68"
                fontWeight="500"
              >
                Days Until Expiration
              </text>
            </svg>

            {hoveredDot ? (
              <div className="absolute top-2 left-14 bg-[#142621] text-white text-[11px] rounded-lg px-2.5 py-1.5 shadow-lg pointer-events-none z-10 tabular-nums max-w-[200px]">
                <p className="font-semibold truncate">{hoveredDot.medicine}</p>
                <p className="text-white/80 font-mono">{hoveredDot.batchNo}</p>
                <p className="text-white/90">
                  Expiry: {hoveredDot.daysLeft}d · Supply: ~{hoveredDot.supplyDays}d
                </p>
              </div>
            ) : null}
          </div>
        </article>
      </section>

      {/* Priority FEFO Batches Table */}
      <section className="bg-light-surface border border-light-outline-variant rounded-2xl overflow-hidden shadow-sm flex flex-col min-w-0">
        <header className="px-4 sm:px-5 py-4 border-b border-light-outline-variant flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <h2 className="text-base sm:text-[17px] font-semibold text-light-on-surface whitespace-nowrap shrink-0">
              Priority FEFO Batches
            </h2>
            <div
              role="tablist"
              aria-label="Batch Filters"
              className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full items-center gap-1 p-1 rounded-full bg-light-surface-container-low border border-light-outline-variant"
            >
              {(
                [
                  ['all', `All Batches (${enriched.length})`],
                  ['expiring', `Expiring < 60d (${enriched.filter((b) => !b.quarantined && b.daysLeft >= 0 && b.daysLeft <= 60).length})`],
                  ['slow', `Slow Movers (${kpis.slowMoverCount})`],
                  ['quarantined', `Quarantined (${kpis.expiredCount})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={filter === id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`px-3 py-1 rounded-full text-xs transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    filter === id
                      ? 'bg-primary-container text-primary font-semibold'
                      : 'text-light-on-surface-variant hover:text-light-on-surface font-medium'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <MagnifyingGlass className="w-3.5 h-3.5 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search table..."
                aria-label="Filter batches table"
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-xs text-light-on-surface placeholder:text-light-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary focus:bg-light-surface"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (eligibleBatches[0]) setTrBatchId(eligibleBatches[0].id);
                setTransferOpen(true);
              }}
              title="Transfer Stock Between Branches"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-light-outline-variant bg-light-surface text-xs font-semibold text-light-on-surface hover:bg-light-surface-container transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowsLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Transfer</span>
            </button>
          </div>
        </header>

        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-5 py-3 text-xs font-semibold text-light-on-surface-variant whitespace-nowrap">
                  Medicine &amp; SKU
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-semibold text-light-on-surface-variant whitespace-nowrap">
                  Batch / Lot #
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-semibold text-light-on-surface-variant whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setSortAsc((prev) => !prev)}
                    className="inline-flex items-center gap-1 hover:text-light-on-surface transition-colors"
                  >
                    Expiry Date
                    <ArrowsDownUp className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-semibold text-light-on-surface-variant whitespace-nowrap">
                  Days Left
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-semibold text-light-on-surface-variant text-right whitespace-nowrap">
                  Qty Remaining
                </th>
                <th scope="col" className="px-3 py-3 text-xs font-semibold text-light-on-surface-variant text-right whitespace-nowrap">
                  Batch Value
                </th>
                <th scope="col" className="px-5 py-3 text-xs font-semibold text-light-on-surface-variant whitespace-nowrap">
                  Recommended Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-light-on-surface-variant">
                    No batches match the selected filter.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const action = getRecommendedAction(b);
                  const daysBadgeStyle =
                    b.status === 'Expired' || b.quarantined
                      ? 'bg-error text-white'
                      : b.daysLeft <= 20
                      ? 'bg-[#D9534F] text-white'
                      : b.daysLeft <= 35
                      ? 'bg-[#EE9322] text-white'
                      : b.daysLeft <= 60
                      ? 'bg-[#F0C946] text-[#3B2F00]'
                      : 'bg-primary-container text-primary';

                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedBatchId(b.id)}
                      className="hover:bg-light-surface-container-low/80 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3 text-sm whitespace-nowrap">
                        <span className="font-semibold text-light-on-surface">{b.medicine}</span>
                        <span className="text-light-on-surface-variant/70 mx-1.5" aria-hidden="true">·</span>
                        <span className="text-xs font-mono text-light-on-surface-variant">{b.sku}</span>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-light-on-surface-variant whitespace-nowrap">
                        {b.batchNo}
                      </td>
                      <td
                        className={`px-3 py-3 text-[13px] tabular-nums whitespace-nowrap ${
                          b.status === 'Expired' ? 'text-error font-semibold' : 'text-light-on-surface'
                        }`}
                      >
                        {formatExpiryShort(b.expiryDate)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${daysBadgeStyle}`}
                        >
                          {b.quarantined
                            ? 'Quarantined'
                            : b.daysLeft < 0
                            ? `Expired (${Math.abs(b.daysLeft)}d)`
                            : `${b.daysLeft} Days`}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[13px] text-light-on-surface tabular-nums text-right whitespace-nowrap">
                        {b.avail.toLocaleString()} {b.unitLabel}
                      </td>
                      <td className="px-3 py-3 text-[13px] font-medium text-light-on-surface tabular-nums text-right whitespace-nowrap">
                        {formatCurrency(b.value, currency)}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => handleRecommendedAction(e, b)}
                          className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${action.style}`}
                        >
                          {action.label}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Receive Goods / Add New Batch Modal */}
      <Modal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        title="Add New Batch to Ledger"
        subtitle={`Destination: ${state.activeBranch}`}
      >
        <form onSubmit={handleReceiveSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="rx-product" className="text-[13px] font-medium text-light-on-surface">
              Medicine
            </label>
            <select
              id="rx-product"
              value={rxProductId}
              onChange={(e) => {
                setRxProductId(e.target.value);
                const prod = state.products.find((p) => p.id === e.target.value);
                if (prod) {
                  setRxCost(prod.costPrice);
                  setRxSupplier(prod.manufacturer);
                }
              }}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
            >
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="rx-batch" className="text-[13px] font-medium text-light-on-surface">
                Batch Number
              </label>
              <input
                id="rx-batch"
                type="text"
                required
                value={rxBatchNo}
                onChange={(e) => setRxBatchNo(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant font-mono text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="rx-expiry" className="text-[13px] font-medium text-light-on-surface">
                Expiry Date
              </label>
              <input
                id="rx-expiry"
                type="date"
                required
                value={rxExpiry}
                onChange={(e) => setRxExpiry(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="rx-supplier" className="text-[13px] font-medium text-light-on-surface">
              Supplier
            </label>
            <input
              id="rx-supplier"
              type="text"
              required
              value={rxSupplier}
              onChange={(e) => setRxSupplier(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="rx-qty" className="text-[13px] font-medium text-light-on-surface">
                Quantity Received
              </label>
              <input
                id="rx-qty"
                type="number"
                min={1}
                required
                value={rxQty}
                onChange={(e) => setRxQty(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="rx-cost" className="text-[13px] font-medium text-light-on-surface">
                Unit Cost ({currency})
              </label>
              <input
                id="rx-cost"
                type="number"
                step="0.01"
                min={0.01}
                required
                value={rxCost}
                onChange={(e) => setRxCost(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setReceiveOpen(false)}
              className="min-h-[42px] px-4 rounded-xl border border-light-outline-variant text-sm font-semibold hover:bg-light-surface-container"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              Commit Batch
            </button>
          </div>
        </form>
      </Modal>

      {/* Branch Transfer Modal */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Inter-Branch Stock Transfer"
        subtitle="Move eligible batch units between pharmacy branches."
      >
        <form onSubmit={handleTransferSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="tr-batch" className="text-[13px] font-medium text-light-on-surface">
              Source Batch
            </label>
            <select
              id="tr-batch"
              value={trBatchId}
              onChange={(e) => setTrBatchId(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
            >
              {eligibleBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchNo} · {b.medicine} ({getBatchAvailable(b)} avail @ {b.branch.split('—')[0].trim()})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="tr-target" className="text-[13px] font-medium text-light-on-surface">
                Destination Branch
              </label>
              <select
                id="tr-target"
                value={trTargetBranch}
                onChange={(e) => setTrTargetBranch(e.target.value as BranchName)}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant bg-light-surface text-sm"
              >
                {BRANCHES.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="tr-qty" className="text-[13px] font-medium text-light-on-surface">
                Transfer Quantity
              </label>
              <input
                id="tr-qty"
                type="number"
                min={1}
                required
                value={trQty}
                onChange={(e) => setTrQty(Number(e.target.value))}
                className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => setTransferOpen(false)}
              className="min-h-[42px] px-4 rounded-xl border border-light-outline-variant text-sm font-semibold hover:bg-light-surface-container"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              Execute Transfer
            </button>
          </div>
        </form>
      </Modal>

      {/* Batch Inspector Modal */}
      <Modal
        open={Boolean(activeBatch)}
        onClose={() => setSelectedBatchId(null)}
        title={activeBatch ? `${activeBatch.medicine} (${activeBatch.batchNo})` : ''}
        subtitle={activeBatch ? `${activeBatch.supplier} · ${activeBatch.branch}` : ''}
      >
        {activeBatch ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <p className="text-xs text-light-on-surface-variant">Physical</p>
                <p className="text-lg font-bold tabular-nums">{activeBatch.physical}</p>
              </div>
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <p className="text-xs text-light-on-surface-variant">Reserved</p>
                <p className="text-lg font-bold tabular-nums">{activeBatch.reserved}</p>
              </div>
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <p className="text-xs text-light-on-surface-variant">Available</p>
                <p className="text-lg font-bold tabular-nums">{activeBatch.avail}</p>
              </div>
              <div className="p-3 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
                <p className="text-xs text-light-on-surface-variant">Unit Cost</p>
                <p className="text-lg font-bold tabular-nums">
                  {formatCurrency(activeBatch.unitCost, currency)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between py-2 border-y border-light-outline-variant text-sm">
              <span className="text-light-on-surface-variant">Physical count adjustment</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustBatchQuantity(activeBatch.id, -5)}
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant hover:bg-light-surface-container text-xs font-semibold tabular-nums"
                >
                  −5
                </button>
                <button
                  type="button"
                  onClick={() => adjustBatchQuantity(activeBatch.id, 10)}
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant hover:bg-light-surface-container text-xs font-semibold tabular-nums"
                >
                  +10
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => toggleQuarantineBatch(activeBatch.id)}
                className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl text-sm font-semibold transition-colors ${
                  activeBatch.quarantined
                    ? 'bg-primary text-on-primary hover:bg-primary-dark'
                    : 'bg-error text-on-error hover:opacity-90'
                }`}
              >
                {activeBatch.quarantined ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Restore to Eligible Stock
                  </>
                ) : (
                  <>
                    <ShieldWarning className="w-4 h-4" />
                    Quarantine Batch
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSelectedBatchId(null)}
                className="min-h-[42px] px-4 rounded-xl border border-light-outline-variant text-sm font-semibold hover:bg-light-surface-container"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
