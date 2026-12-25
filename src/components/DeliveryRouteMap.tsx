import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  Crosshair,
  MapPin,
  Warning as AlertTriangle,
  SpinnerGap as Loader2,
  NavigationArrow as Navigation,
} from '@phosphor-icons/react';

export interface CourierCoords {
  lat: number;
  lng: number;
  accuracyMeters: number;
}

export interface RouteMetrics {
  distanceKm: number;
  durationMins: number;
}

export function buildDialHref(phone: string): string {
  const cleaned = phone.trim();
  const hasPlus = cleaned.startsWith('+');
  const digits = cleaned.replace(/[^\d]/g, '');
  return digits ? `tel:${hasPlus ? '+' : ''}${digits}` : '#';
}

export function buildGoogleMapsNavUrl(
  destinationAddress: string,
  origin?: { lat: number; lng: number } | null
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: destinationAddress,
    travelmode: 'driving',
  });
  if (origin) {
    params.set('origin', `${origin.lat},${origin.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

interface DeliveryMapInnerProps {
  address: string;
  recipient: string;
  zone: string;
  courierCoords: CourierCoords | null;
  onRouteMetrics: (metrics: RouteMetrics | null) => void;
  onResolvedAddress: (formatted: string | null) => void;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function DeliveryMapInner({
  address,
  recipient,
  zone,
  courierCoords,
  onRouteMetrics,
  onResolvedAddress,
}: DeliveryMapInnerProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [destCoords, setDestCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [formattedAddress, setFormattedAddress] = useState<string>(address);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [destMarkerRef, destMarker] = useAdvancedMarkerRef();

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastPlaceKeyRef = useRef<string | null>(null);
  const lastRouteKeyRef = useRef<string | null>(null);
  const inFlightRouteRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onRouteMetricsRef = useRef(onRouteMetrics);
  const onResolvedAddressRef = useRef(onResolvedAddress);

  useEffect(() => {
    onRouteMetricsRef.current = onRouteMetrics;
    onResolvedAddressRef.current = onResolvedAddress;
  });

  // 1. Resolve delivery address string into live coordinates via Places API (New).
  const placeKey = address.trim();
  useEffect(() => {
    if (!placeKey || !placesLib) return;
    if (lastPlaceKeyRef.current === placeKey) return;

    let cancelled = false;
    setLookupLoading(true);
    setLookupError(null);
    setDestCoords(null);
    setFormattedAddress(placeKey);

    placesLib.Place.searchByText({
      textQuery: placeKey,
      fields: ['location', 'formattedAddress'],
      maxResultCount: 1,
    })
      .then(({ places }) => {
        if (cancelled) return;
        lastPlaceKeyRef.current = placeKey;
        setLookupLoading(false);
        const match = places?.[0];
        if (!match?.location) {
          setLookupError('Address could not be pinned on the map. Use Navigate to open Google Maps directly.');
          onResolvedAddressRef.current(null);
          return;
        }
        const loc: google.maps.LatLngLiteral = {
          lat: match.location.lat(),
          lng: match.location.lng(),
        };
        setDestCoords(loc);
        const fmt = match.formattedAddress || placeKey;
        setFormattedAddress(fmt);
        onResolvedAddressRef.current(fmt);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        lastPlaceKeyRef.current = placeKey;
        setLookupLoading(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error locating delivery address:', err);
        setLookupError('Unable to pin this address right now. Use Navigate to open Google Maps directly.');
        onResolvedAddressRef.current(null);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, placeKey]);

  // 2. Center camera on destination when courier GPS isn't active yet.
  useEffect(() => {
    if (!map) return;
    if (destCoords && !courierCoords) {
      map.panTo(destCoords);
      map.setZoom(15);
    } else if (!destCoords && courierCoords) {
      map.panTo({ lat: courierCoords.lat, lng: courierCoords.lng });
      map.setZoom(15);
    }
  }, [map, destCoords, courierCoords?.lat, courierCoords?.lng]);

  // 3. Compute driving route from live courier GPS to destination via Routes API (Route.computeRoutes).
  const originKey = courierCoords
    ? `${courierCoords.lat.toFixed(4)},${courierCoords.lng.toFixed(4)}`
    : '';
  const destKey = destCoords
    ? `${destCoords.lat.toFixed(5)},${destCoords.lng.toFixed(5)}`
    : '';

  useEffect(() => {
    if (!originKey || !destKey || !routesLib || !map || !courierCoords || !destCoords) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      setRouteMetrics(null);
      setRouteError(null);
      onRouteMetricsRef.current(null);
      return;
    }

    const requestKey = `${originKey}->${destKey}:DRIVING`;
    if (lastRouteKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRouteRef.current?.key === requestKey) {
      activePromise = inFlightRouteRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastRouteKeyRef.current = null;
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: courierCoords.lat, lng: courierCoords.lng },
        destination: { lat: destCoords.lat, lng: destCoords.lng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRouteRef.current = { key: requestKey, promise: activePromise };
    }

    setRouteError(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          setRouteMetrics(null);
          onRouteMetricsRef.current(null);
          setRouteError('No driving route found between your GPS position and this stop.');
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#087F65',
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 36);
        }

        const metrics: RouteMetrics = {
          distanceKm: Number(((primaryRoute.distanceMeters ?? 0) / 1000).toFixed(2)),
          durationMins: Math.max(1, Math.round((primaryRoute.durationMillis ?? 0) / 60000)),
        };
        setRouteMetrics(metrics);
        onRouteMetricsRef.current(metrics);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRouteRef.current?.key === requestKey) {
          inFlightRouteRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing delivery route:', err);
        setRouteMetrics(null);
        onRouteMetricsRef.current(null);
        setRouteError('Unable to calculate live route right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey]);

  // Clean up polylines on unmount.
  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  if (lookupLoading && !destCoords && !courierCoords) {
    return (
      <div className="h-[260px] w-full rounded-xl bg-light-surface-container-low border border-light-outline-variant flex flex-col items-center justify-center gap-2 text-light-on-surface-variant text-xs">
        <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
        <span>Pinning delivery location on Google Maps...</span>
      </div>
    );
  }

  if (!destCoords && !courierCoords) {
    return (
      <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col items-center text-center gap-2 text-xs text-light-on-surface-variant">
        <AlertTriangle className="w-5 h-5 text-warning" aria-hidden="true" />
        <p>{lookupError ?? 'Enable Live GPS below or tap Navigate to open turn-by-turn directions.'}</p>
      </div>
    );
  }

  const initialCenter = courierCoords
    ? { lat: courierCoords.lat, lng: courierCoords.lng }
    : destCoords!;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="h-[260px] w-full rounded-xl overflow-hidden border border-light-outline-variant relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={initialCenter}
          defaultZoom={14}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          {destCoords ? (
            <>
              <AdvancedMarker
                ref={destMarkerRef}
                position={destCoords}
                onClick={() => setInfoOpen(true)}
                title={recipient}
              >
                <Pin background="#087F65" borderColor="#05634E" glyphColor="#FFFFFF" />
              </AdvancedMarker>
              {infoOpen && destMarker ? (
                <InfoWindow
                  anchor={destMarker}
                  maxWidth={220}
                  onCloseClick={() => setInfoOpen(false)}
                >
                  <div className="text-xs text-slate-800 space-y-0.5">
                    <p className="font-semibold">{recipient}</p>
                    <p>{formattedAddress}</p>
                    <p className="text-slate-500">{zone}</p>
                    {routeMetrics ? (
                      <p className="font-semibold text-emerald-700 pt-0.5">
                        {routeMetrics.distanceKm} km · ~{routeMetrics.durationMins} min drive
                      </p>
                    ) : null}
                  </div>
                </InfoWindow>
              ) : null}
            </>
          ) : null}

          {courierCoords ? (
            <AdvancedMarker
              position={{ lat: courierCoords.lat, lng: courierCoords.lng }}
              title="Your Live GPS Position"
            >
              <div className="relative flex items-center justify-center">
                <span className="animate-ping absolute w-7 h-7 rounded-full bg-sky-400/60" />
                <span className="relative w-4 h-4 rounded-full bg-sky-600 border-2 border-white shadow-md" />
              </div>
            </AdvancedMarker>
          ) : null}
        </GoogleMap>
      </div>
      {lookupError ? (
        <p className="text-[11px] text-warning flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {lookupError}
        </p>
      ) : null}
      {routeError ? (
        <p className="text-[11px] text-warning flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {routeError}
        </p>
      ) : null}
    </div>
  );
}

interface DeliveryRouteMapProps {
  address: string;
  recipient: string;
  zone: string;
  courierCoords: CourierCoords | null;
  gpsActive: boolean;
  gpsLoading: boolean;
  gpsError: string | null;
  onToggleGps: () => void;
  onRouteMetrics: (metrics: RouteMetrics | null) => void;
  onResolvedAddress: (formatted: string | null) => void;
}

export function DeliveryRouteMap({
  address,
  recipient,
  zone,
  courierCoords,
  gpsActive,
  gpsLoading,
  gpsError,
  onToggleGps,
  onRouteMetrics,
  onResolvedAddress,
}: DeliveryRouteMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const [mapOpen, setMapOpen] = useState(true);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleGps}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
            gpsActive
              ? 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
              : 'bg-light-surface border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
          }`}
        >
          {gpsLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{gpsActive ? 'Stop Live GPS' : 'Locate Me (Live GPS)'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMapOpen((prev) => !prev)}
          className="text-xs font-semibold text-primary hover:text-primary-dark"
        >
          {mapOpen ? 'Hide map' : 'Show map'}
        </button>
      </div>

      {courierCoords ? (
        <p className="text-[11px] text-sky-800 flex items-center gap-1 tabular-nums">
          <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Live GPS locked (±{Math.round(courierCoords.accuracyMeters)}m) — routing from your position
        </p>
      ) : null}

      {gpsError ? (
        <p className="text-[11px] text-error flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {gpsError}
        </p>
      ) : null}

      {mapOpen ? (
        apiKey ? (
          <APIProvider apiKey={apiKey} libraries={['places', 'routes', 'marker']}>
            <DeliveryMapInner
              key={address}
              address={address}
              recipient={recipient}
              zone={zone}
              courierCoords={courierCoords}
              onRouteMetrics={onRouteMetrics}
              onResolvedAddress={onResolvedAddress}
            />
          </APIProvider>
        ) : (
          <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-4 flex items-center gap-2 text-xs text-light-on-surface-variant">
            <MapPin className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>Interactive map preview unavailable — use Navigate to open live Google Maps directions.</span>
          </div>
        )
      ) : null}
    </div>
  );
}
