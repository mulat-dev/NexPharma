import { useMemo, useState } from 'react';
import {
  DownloadSimple as Download,
} from '@phosphor-icons/react';
import { Icon3D } from '../components/Icon3D';
import { usePharmacy } from '../context/PharmacyContext';
import { StatusBadge } from '../components/UiPrimitives';
import {
  downloadCsv,
  formatCurrency,
  getBatchAvailable,
  getBatchStatus,
} from '../utils/format';

const WEEKLY_DATA = [
  { day: 'Mon', sales: 10420, profit: 3560, salesPct: 62, profitPct: 24 },
  { day: 'Tue', sales: 12180, profit: 4190, salesPct: 74, profitPct: 28 },
  { day: 'Wed', sales: 11340, profit: 3880, salesPct: 68, profitPct: 25 },
  { day: 'Thu', sales: 13950, profit: 4770, salesPct: 86, profitPct: 32 },
  { day: 'Fri', sales: 15120, profit: 5180, salesPct: 92, profitPct: 35 },
  { day: 'Sat', sales: 13185, profit: 4510, salesPct: 79, profitPct: 29 },
  { day: 'Sun', sales: 14820, profit: 5070, salesPct: 89, profitPct: 34 },
];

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

  const urgentRxCount = useMemo(
    () =>
      state.prescriptions.filter(
        (p) => (p.status === 'Pending' || p.status === 'Under Review') && p.isUrgent
      ).length,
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
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Today&apos;s Sales</h2>
            <Icon3D name="sales" size={40} className="group-hover:scale-110 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {formatCurrency(todaySales, currency)}
            </p>
            <p className="text-[13px] text-primary tabular-nums">
              +12.4% vs. yesterday ({totalOrdersToday} orders)
            </p>
          </div>
        </article>

        <article className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-cyan-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Monthly Gross Profit</h2>
            <Icon3D name="profit" size={40} className="group-hover:scale-110 transition-transform" />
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

        <article className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-indigo-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Eligible Stock Value</h2>
            <Icon3D name="inventory" size={40} className="group-hover:scale-110 transition-transform" />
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

        <article className="xl:col-span-3 h-full bg-light-surface border border-light-outline-variant hover:border-amber-300 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2 group">
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-medium text-light-on-surface-variant">Pending Rx Queue</h2>
            <Icon3D name="rx" size={40} className="group-hover:scale-110 transition-transform" />
          </header>
          <div className="flex flex-col gap-1">
            <p className="text-2xl font-bold text-light-on-surface tabular-nums tracking-tight">
              {pendingRxCount}
            </p>
            <p className="text-[13px] text-on-warning-container tabular-nums">
              {urgentRxCount} urgent · {batchAlertCount} batch alerts active
            </p>
          </div>
        </article>
      </section>

      {/* Middle 12-Column Row: Sales Trend (8 cols) + Prescription Queue (4 cols) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <article className="xl:col-span-8 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Icon3D name="accounting" size={30} />
              <div className="flex flex-col gap-0.5">
                <h2 className="text-xl font-semibold text-light-on-surface">Sales &amp; Gross Profit Trend</h2>
                <p className="text-[13px] text-light-on-surface-variant">
                  Combined POS and online store revenue over the past 7 days
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary inline-block" />
                Net Sales
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary-container border border-primary inline-block" />
                Gross Profit
              </span>
            </div>
          </header>

          <div className="w-full pt-2">
            <div className="grid grid-cols-7 gap-2 items-end h-56 pt-6 border-b border-light-outline-variant pb-2 relative">
              {WEEKLY_DATA.map((d) => {
                const isSunday = d.day === 'Sun';
                const salesVal = isSunday ? d.sales + extraOrdersTotal : d.sales;
                const profitVal = isSunday ? d.profit + extraOrdersTotal * 0.342 : d.profit;
                const isHovered = hoveredDay === d.day;
                return (
                  <div
                    key={d.day}
                    className="flex flex-col items-center gap-2 h-full justify-end relative group cursor-pointer"
                    onMouseEnter={() => setHoveredDay(d.day)}
                    onMouseLeave={() => setHoveredDay(null)}
                  >
                    {isHovered ? (
                      <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-light-on-surface text-white text-[11px] rounded-lg px-2.5 py-1.5 shadow-lg whitespace-nowrap z-10 pointer-events-none tabular-nums">
                        <div className="font-semibold">{d.day}</div>
                        <div>Sales: {formatCurrency(salesVal, currency)}</div>
                        <div className="text-primary-container">Profit: {formatCurrency(profitVal, currency)}</div>
                      </div>
                    ) : null}
                    <div className="w-full max-w-[44px] flex items-end justify-center gap-1.5 h-40">
                      <div
                        className="w-4 bg-primary rounded-t-sm transition-opacity duration-150 group-hover:opacity-90"
                        style={{ height: `${Math.min(100, d.salesPct + (isSunday && extraOrdersTotal > 0 ? 4 : 0))}%` }}
                      />
                      <div
                        className="w-4 bg-primary-container border border-primary rounded-t-sm transition-opacity duration-150 group-hover:opacity-80"
                        style={{ height: `${Math.min(100, d.profitPct)}%` }}
                      />
                    </div>
                    <span
                      className={`text-xs tabular-nums ${
                        isSunday ? 'text-light-on-surface font-semibold' : 'text-light-on-surface-variant font-medium'
                      }`}
                    >
                      {d.day}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
              <span className="text-[13px] text-light-on-surface-variant tabular-nums">
                7-Day Total: {formatCurrency(91015 + extraOrdersTotal, currency)} Net Sales ·{' '}
                {formatCurrency(31160 + extraOrdersTotal * 0.342, currency)} Gross Profit
              </span>
              <span className="text-xs font-semibold text-primary tabular-nums">POS 64% / Online 36%</span>
            </div>
          </div>
        </article>

        {/* Prescription Review Queue Card */}
        <article className="xl:col-span-4 bg-light-surface border border-light-outline-variant rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
          <header className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <Icon3D name="rx" size={30} />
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
              <Icon3D name="warning" size={30} />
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
              <Icon3D name="purchases" size={30} />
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
