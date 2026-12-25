import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  ShieldCheck,
  Money as Banknote,
  Phone,
  NavigationArrow as Navigation,
  Camera,
  ArrowLeft,
  CheckCircle as CheckCircle2,
  Copy,
} from '@phosphor-icons/react';
import { BrandLogo } from '../components/BrandLogo';
import {
  DeliveryRouteMap,
  buildDialHref,
  buildGoogleMapsNavUrl,
  type CourierCoords,
  type RouteMetrics,
} from '../components/DeliveryRouteMap';
import { usePharmacy } from '../context/PharmacyContext';
import { Modal, StatusBadge } from '../components/UiPrimitives';
import { formatCurrency } from '../utils/format';

export function DeliveryPortalView() {
  const { state, setActiveRoute, recordProofOfDelivery, pushToast, userProfile, signOut } = usePharmacy();
  const canReturnToAdmin = userProfile?.role !== 'delivery_courier' && userProfile?.role !== 'customer';
  const [onDuty, setOnDuty] = useState(true);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [podOpen, setPodOpen] = useState(false);

  const [proofRecipient, setProofRecipient] = useState('');
  const [idVerified, setIdVerified] = useState(true);
  const [codCollected, setCodCollected] = useState(true);
  const [proofNote, setProofNote] = useState('Handed directly to recipient.');

  // User-initiated, revocable live courier GPS tracking
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [courierCoords, setCourierCoords] = useState<CourierCoords | null>(null);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const stopGps = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
    setGpsLoading(false);
  }, []);

  const toggleGps = useCallback(() => {
    if (gpsActive) {
      stopGps();
      setCourierCoords(null);
      setRouteMetrics(null);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Live GPS is not supported by this browser.');
      return;
    }
    setGpsError(null);
    setGpsLoading(true);
    setGpsActive(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsLoading(false);
        setGpsError(null);
        setCourierCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        });
      },
      (err) => {
        setGpsLoading(false);
        setGpsActive(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable GPS in browser settings to track live route.'
            : 'Unable to determine your live GPS position right now.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  }, [gpsActive, stopGps]);

  useEffect(() => {
    return () => stopGps();
  }, [stopGps]);

  const currency = state.settings.currency;

  const remainingStops = useMemo(
    () => state.deliveries.filter((d) => d.status !== 'Delivered'),
    [state.deliveries]
  );
  const deliveredStops = useMemo(
    () => state.deliveries.filter((d) => d.status === 'Delivered'),
    [state.deliveries]
  );

  const activeStop =
    remainingStops.find((d) => d.id === selectedStopId) ??
    remainingStops.find((d) => d.status === 'In Transit') ??
    remainingStops[0] ??
    null;

  useEffect(() => {
    setResolvedAddress(null);
    setRouteMetrics(null);
  }, [activeStop?.id]);

  const upcomingStops = remainingStops.filter((d) => d.id !== activeStop?.id);
  const codTotal = remainingStops.reduce((sum, d) => sum + d.codDue, 0);

  const branchShort = state.activeBranch.split('—')[0].trim();

  const openPodModal = () => {
    if (!activeStop) return;
    setProofRecipient(activeStop.recipient);
    setIdVerified(activeStop.rxRequired);
    setCodCollected(activeStop.codDue > 0);
    setPodOpen(true);
  };

  const handlePodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStop) return;
    recordProofOfDelivery({
      deliveryId: activeStop.id,
      recipientName: proofRecipient || activeStop.recipient,
      idVerified,
      codCollected,
      note: proofNote,
    });
    setPodOpen(false);
    setSelectedStopId(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-background text-light-on-background">
      {/* Subtle Return Bar to Admin Suite */}
      <div className="bg-light-on-surface text-white text-xs px-4 py-1.5 flex items-center justify-between gap-4">
        <span>Courier Mobile View · {userProfile?.displayName ?? 'Courier'}</span>
        {canReturnToAdmin ? (
          <button
            type="button"
            onClick={() => setActiveRoute('dashboard')}
            className="inline-flex items-center gap-1 font-semibold text-primary-container hover:underline whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Admin Suite
          </button>
        ) : (
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1 font-semibold text-primary-container hover:underline whitespace-nowrap"
          >
            Sign out
          </button>
        )}
      </div>

      <div className="flex-1 flex flex-col max-w-md w-full mx-auto bg-light-background shadow-sm border-x border-light-outline-variant/60">
        {/* Mobile Delivery Header */}
        <header className="bg-light-surface border-b border-light-outline-variant px-4 py-4 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2.5">
            <BrandLogo variant="mark" size={38} />
            <div className="flex flex-col">
              <span className="text-base font-semibold text-light-on-surface leading-tight">
                Delivery Portal
              </span>
              <span className="text-[13px] text-light-on-surface-variant leading-tight">
                {userProfile?.displayName ?? 'Courier'} · {branchShort}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setOnDuty((prev) => !prev);
              pushToast(onDuty ? 'Courier set to Off Duty.' : 'Courier set to On Duty.', 'info');
            }}
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
              onDuty
                ? 'bg-primary-container text-on-primary-container'
                : 'bg-light-surface-container text-light-on-surface-variant'
            }`}
          >
            {onDuty ? 'On Duty' : 'Off Duty'}
          </button>
        </header>

        {/* Main Mobile Content */}
        <main className="flex-1 p-4 flex flex-col gap-4">
          {/* Summary Strip */}
          <section aria-label="Shift Summary" className="grid grid-cols-2 gap-2.5">
            <div className="bg-light-surface border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant">Assigned Stops</span>
              <span className="text-2xl font-bold text-light-on-surface tabular-nums">
                {remainingStops.length}
              </span>
            </div>
            <div className="bg-light-surface border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-1">
              <span className="text-xs font-semibold text-light-on-surface-variant">COD to Collect</span>
              <span className="text-2xl font-bold text-light-on-surface tabular-nums">
                {formatCurrency(codTotal, currency)}
              </span>
            </div>
          </section>

          {/* Active Stop Card */}
          {activeStop ? (
            <section
              aria-label="Current Delivery"
              className="bg-light-surface border border-primary rounded-2xl p-4 shadow-sm flex flex-col gap-4"
            >
              <header className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-xs text-primary font-medium">
                    ACTIVE STOP · {activeStop.orderId}
                  </span>
                  <h1 className="text-xl font-semibold text-light-on-surface">{activeStop.recipient}</h1>
                </div>
                <StatusBadge variant="info" label={activeStop.status} />
              </header>

              <div className="flex flex-col gap-2 text-light-on-surface">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin className="w-[18px] h-[18px] text-light-on-surface-variant shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="text-sm">
                      {resolvedAddress ?? activeStop.address} · {activeStop.zone}{' '}
                      <span className="tabular-nums text-light-on-surface-variant">
                        ({routeMetrics
                          ? `${routeMetrics.distanceKm} km · ~${routeMetrics.durationMins} min drive`
                          : `${activeStop.distanceKm} km`})
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(resolvedAddress ?? activeStop.address);
                      pushToast('Delivery address copied.', 'info');
                    }}
                    aria-label="Copy delivery address"
                    title="Copy address"
                    className="p-1.5 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface shrink-0"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Phone className="w-[18px] h-[18px] text-light-on-surface-variant shrink-0" aria-hidden="true" />
                    <a
                      href={buildDialHref(activeStop.phone)}
                      className="text-sm font-mono font-medium text-primary hover:underline truncate"
                    >
                      {activeStop.phone}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeStop.phone);
                      pushToast('Phone number copied.', 'info');
                    }}
                    aria-label="Copy phone number"
                    title="Copy phone"
                    className="p-1.5 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface shrink-0"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                {activeStop.rxRequired ? (
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
                    <span className="text-[13px] text-on-primary-container">
                      Rx Package · Verify recipient ID on hand-off
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center gap-2">
                  <Banknote className="w-[18px] h-[18px] text-light-on-surface-variant shrink-0" aria-hidden="true" />
                  <span className="text-[13px] text-light-on-surface-variant tabular-nums">
                    {activeStop.codDue > 0
                      ? `Collect COD ${formatCurrency(activeStop.codDue, currency)} on arrival`
                      : `Paid Online (${formatCurrency(activeStop.amount, currency)}) · No COD due`}
                  </span>
                </div>
              </div>

              <DeliveryRouteMap
                address={activeStop.address}
                recipient={activeStop.recipient}
                zone={activeStop.zone}
                courierCoords={courierCoords}
                gpsActive={gpsActive}
                gpsLoading={gpsLoading}
                gpsError={gpsError}
                onToggleGps={toggleGps}
                onRouteMetrics={setRouteMetrics}
                onResolvedAddress={setResolvedAddress}
              />

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={buildDialHref(activeStop.phone)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container text-[13px] font-semibold"
                >
                  <Phone className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
                  <span>Call</span>
                </a>
                <a
                  href={buildGoogleMapsNavUrl(resolvedAddress ?? activeStop.address, courierCoords)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container text-[13px] font-semibold"
                >
                  <Navigation className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
                  <span>Navigate</span>
                </a>
              </div>

              <button
                type="button"
                onClick={openPodModal}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-dark text-sm font-semibold transition-colors"
              >
                <Camera className="w-5 h-5" aria-hidden="true" />
                <span>Record Proof of Delivery</span>
              </button>
            </section>
          ) : (
            <section className="bg-light-surface border border-light-outline-variant rounded-2xl p-6 text-center flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-primary" />
              <h2 className="text-base font-semibold">All assigned stops completed</h2>
              <p className="text-xs text-light-on-surface-variant">
                Return to Main Branch to reconcile COD and close your manifest.
              </p>
            </section>
          )}

          {/* Upcoming Stops */}
          <section aria-label="Upcoming Stops" className="flex flex-col gap-2">
            <h2 className="text-base font-semibold text-light-on-surface">
              Next Stops ({upcomingStops.length})
            </h2>
            {upcomingStops.length === 0 ? (
              <div className="bg-light-surface border border-light-outline-variant rounded-2xl p-4 text-xs text-light-on-surface-variant text-center">
                No additional stops in queue.
              </div>
            ) : (
              <div className="bg-light-surface border border-light-outline-variant rounded-2xl divide-y divide-light-outline-variant overflow-hidden">
                {upcomingStops.map((stop) => (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => setSelectedStopId(stop.id)}
                    className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-light-surface-container-low transition-colors"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                        {stop.orderId} · ETA {stop.eta}
                      </span>
                      <span className="text-[13px] font-medium text-light-on-surface truncate">
                        {stop.recipient} · {stop.address}
                      </span>
                    </div>
                    {stop.codDue > 0 ? (
                      <span className="text-xs font-semibold text-on-warning-container bg-warning-container px-2 py-1 rounded-full tabular-nums shrink-0">
                        COD {formatCurrency(stop.codDue, currency)}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-on-primary-container bg-primary-container px-2 py-1 rounded-full shrink-0">
                        Paid
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Completed Stops */}
          {deliveredStops.length > 0 ? (
            <section className="flex flex-col gap-2 pt-2">
              <h2 className="text-sm font-semibold text-light-on-surface-variant">
                Completed ({deliveredStops.length})
              </h2>
              <div className="bg-light-surface border border-light-outline-variant rounded-2xl divide-y divide-light-outline-variant overflow-hidden">
                {deliveredStops.map((stop) => (
                  <div key={stop.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex flex-col">
                      <span className="font-mono text-light-on-surface-variant">
                        {stop.orderId} · Delivered {stop.deliveredAt}
                      </span>
                      <span className="font-medium text-light-on-surface">{stop.recipient}</span>
                    </div>
                    <StatusBadge variant="success" icon="check" label="Delivered" />
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </main>
      </div>

      {/* Proof of Delivery Modal */}
      <Modal
        open={podOpen}
        onClose={() => setPodOpen(false)}
        title={`Record Proof of Delivery — ${activeStop?.orderId ?? ''}`}
        subtitle="Confirm recipient hand-off before closing this stop."
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePodSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Received By</label>
            <input
              required
              value={proofRecipient}
              onChange={(e) => setProofRecipient(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          {activeStop?.rxRequired ? (
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={idVerified}
                onChange={(e) => setIdVerified(e.target.checked)}
                className="w-4 h-4 rounded border-light-outline text-primary focus:ring-primary"
              />
              <span>Recipient photo ID verified for Rx package</span>
            </label>
          ) : null}
          {activeStop && activeStop.codDue > 0 ? (
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={codCollected}
                onChange={(e) => setCodCollected(e.target.checked)}
                className="w-4 h-4 rounded border-light-outline text-primary focus:ring-primary"
              />
              <span>
                Collected COD {formatCurrency(activeStop.codDue, currency)} in cash
              </span>
            </label>
          ) : null}
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium">Hand-off Note</label>
            <textarea
              rows={2}
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              className="p-2.5 rounded-lg border border-light-outline-variant text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPodOpen(false)}
              className="min-h-[42px] px-4 rounded-lg border border-light-outline-variant text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-lg bg-primary text-on-primary text-sm font-semibold hover:bg-primary-dark"
            >
              Confirm Delivered
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
