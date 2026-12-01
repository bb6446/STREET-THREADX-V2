import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Navigation,
  MapPin,
  RefreshCw,
  Pause,
  Play,
  Compass,
  Clock,
  Truck,
  Phone,
  CheckCircle2,
  XCircle,
  Radio
} from 'lucide-react';
import { LiveGpsTelemetry, Order, GpsRouteWaypoint } from '../types';
import { fetchLiveGpsTelemetry, pingLiveGpsTelemetry } from '../services/gpsTrackingService';

interface LiveGpsTrackerCardProps {
  order: Order;
}

const POLL_INTERVAL_MS = 3000;

export const LiveGpsTrackerCard: React.FC<LiveGpsTrackerCardProps> = ({ order }) => {
  const [telemetry, setTelemetry] = useState<LiveGpsTelemetry | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isLivePolling, setIsLivePolling] = useState<boolean>(true);
  const [secondsUntilNextPing, setSecondsUntilNextPing] = useState<number>(3);
  const [selectedWaypoint, setSelectedWaypoint] = useState<GpsRouteWaypoint | null>(null);

  const isTerminalOrder =
    order.status === 'DELIVERED' || order.status === 'CANCELLED';

  const loadTelemetry = useCallback(
    async (manualAdvance: boolean = false) => {
      if (manualAdvance) {
        setIsRefreshing(true);
      }
      try {
        const nextData = manualAdvance
          ? await pingLiveGpsTelemetry(order)
          : await fetchLiveGpsTelemetry(order);
        setTelemetry(nextData);
        setSecondsUntilNextPing(3);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [order]
  );

  // Initial load on order change
  useEffect(() => {
    setIsLoading(true);
    setSelectedWaypoint(null);
    loadTelemetry(false);
  }, [order.id, order.status, order.shippingAddress, loadTelemetry]);

  // Real-time 3-second polling interval for active shipments
  useEffect(() => {
    if (!isLivePolling || isTerminalOrder) return;

    const pollTimer = setInterval(() => {
      loadTelemetry(false);
    }, POLL_INTERVAL_MS);

    const countdownTimer = setInterval(() => {
      setSecondsUntilNextPing(prev => (prev <= 1 ? 3 : prev - 1));
    }, 1000);

    return () => {
      clearInterval(pollTimer);
      clearInterval(countdownTimer);
    };
  }, [isLivePolling, isTerminalOrder, loadTelemetry]);

  // Map real lat/lng bounds to normalized SVG coordinates (720 x 300)
  const projectedMap = useMemo(() => {
    if (!telemetry || telemetry.routeWaypoints.length === 0) return null;

    const width = 720;
    const height = 300;
    const padX = 64;
    const padY = 48;

    const allLats = [
      ...telemetry.routeWaypoints.map(w => w.latitude),
      telemetry.latitude
    ];
    const allLngs = [
      ...telemetry.routeWaypoints.map(w => w.longitude),
      telemetry.longitude
    ];

    const minLat = Math.min(...allLats);
    const maxLat = Math.max(...allLats);
    const minLng = Math.min(...allLngs);
    const maxLng = Math.max(...allLngs);

    const latSpan = Math.max(0.015, maxLat - minLat);
    const lngSpan = Math.max(0.015, maxLng - minLng);

    const project = (lat: number, lng: number) => {
      const x =
        padX + ((lng - minLng) / lngSpan) * (width - padX * 2);
      const y =
        height - padY - ((lat - minLat) / latSpan) * (height - padY * 2);
      return { x, y };
    };

    const waypointsProjected = telemetry.routeWaypoints.map(wp => ({
      ...wp,
      ...project(wp.latitude, wp.longitude)
    }));

    const vehiclePos = project(telemetry.latitude, telemetry.longitude);

    const breadcrumbsProjected = telemetry.recentBreadcrumbs.map(pt => ({
      ...pt,
      ...project(pt.latitude, pt.longitude)
    }));

    const fullPath = waypointsProjected
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const reachedWaypoints = waypointsProjected.filter(w => w.reached);
    const activeTrailPoints = [...reachedWaypoints, vehiclePos];
    const completedPath =
      activeTrailPoints.length >= 2
        ? activeTrailPoints
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ')
        : '';

    return {
      width,
      height,
      waypointsProjected,
      vehiclePos,
      breadcrumbsProjected,
      fullPath,
      completedPath
    };
  }, [telemetry]);

  const phaseLabel = useMemo(() => {
    if (!telemetry) return 'Connecting...';
    switch (telemetry.shipmentPhase) {
      case 'PREPARING_DISPATCH':
        return 'Preparing Dispatch';
      case 'PICKED_UP':
        return 'Picked Up by Courier';
      case 'IN_TRANSIT':
        return 'In Transit';
      case 'OUT_FOR_DELIVERY':
        return 'Out for Delivery';
      case 'DELIVERED':
        return 'Delivered to Recipient';
      case 'CANCELLED':
        return 'Shipment Cancelled';
      default:
        return 'Active Transit';
    }
  }, [telemetry]);

  if (isLoading && !telemetry) {
    return (
      <div className="mb-6 border border-slate-800 bg-slate-950 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="h-4 w-48 bg-slate-800 animate-pulse" />
          <div className="h-4 w-24 bg-slate-800 animate-pulse" />
        </div>
        <div className="h-56 w-full bg-slate-900/70 border border-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!telemetry) return null;

  return (
    <section
      aria-label="Live GPS Shipment Tracking"
      className="mb-8 border border-slate-800 bg-slate-950 text-slate-100"
    >
      {/* Top Status & Control Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium">
            {telemetry.isActiveShipment ? (
              <Radio
                className={`w-4 h-4 text-[#0055ff] ${
                  isLivePolling ? 'animate-pulse' : ''
                }`}
              />
            ) : telemetry.shipmentPhase === 'DELIVERED' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400" />
            )}
            <h2 className="text-sm font-bold tracking-tight text-white">
              Live GPS Shipment Location
            </h2>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span
              className={`text-xs font-semibold ${
                telemetry.shipmentPhase === 'DELIVERED'
                  ? 'text-emerald-400'
                  : telemetry.shipmentPhase === 'CANCELLED'
                    ? 'text-rose-400'
                    : 'text-[#4da6ff]'
              }`}
            >
              {phaseLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
            <span>{telemetry.carrierName}</span>
            <span aria-hidden="true">·</span>
            <span>{telemetry.trackingNumber}</span>
            <span aria-hidden="true">·</span>
            <span>Vehicle {telemetry.vehicleId}</span>
            <span aria-hidden="true">·</span>
            <span>
              {telemetry.isActiveShipment
                ? isLivePolling
                  ? `Next update in ${secondsUntilNextPing}s`
                  : 'Auto-refresh paused'
                : `Last signal ${telemetry.lastPingDisplay}`}
            </span>
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {telemetry.isActiveShipment && (
            <button
              type="button"
              onClick={() => setIsLivePolling(prev => !prev)}
              className="px-3 py-2 border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {isLivePolling ? (
                <>
                  <Pause className="w-3.5 h-3.5 text-amber-400" />
                  <span>Pause Live</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Resume Live</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => loadTelemetry(true)}
            disabled={isRefreshing}
            className="px-3 py-2 bg-[#0055ff] hover:bg-blue-600 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh GPS</span>
          </button>
        </div>
      </div>

      {/* Interactive SVG Route Map */}
      {projectedMap && (
        <div className="relative bg-[#050914] border-b border-slate-800 overflow-hidden">
          <svg
            viewBox={`0 0 ${projectedMap.width} ${projectedMap.height}`}
            className="w-full h-56 sm:h-64 block select-none"
            role="img"
            aria-label={`Live GPS route map showing courier at latitude ${telemetry.latitude} and longitude ${telemetry.longitude}`}
          >
            <defs>
              <pattern
                id="gpsGridMajor"
                width="60"
                height="60"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 60 0 L 0 0 0 60"
                  fill="none"
                  stroke="#131c31"
                  strokeWidth="1"
                />
              </pattern>
              <pattern
                id="gpsGridMinor"
                width="15"
                height="15"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 15 0 L 0 0 0 15"
                  fill="none"
                  stroke="#0b1120"
                  strokeWidth="0.75"
                />
              </pattern>
            </defs>

            <rect
              width="100%"
              height="100%"
              fill="url(#gpsGridMinor)"
            />
            <rect
              width="100%"
              height="100%"
              fill="url(#gpsGridMajor)"
            />

            {/* Planned Full Route */}
            <path
              d={projectedMap.fullPath}
              fill="none"
              stroke="#334155"
              strokeWidth="2.5"
              strokeDasharray="6 6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Covered Transit Route */}
            {projectedMap.completedPath && (
              <path
                d={projectedMap.completedPath}
                fill="none"
                stroke="#0055ff"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Recent GPS Ping Breadcrumbs */}
            {projectedMap.breadcrumbsProjected.slice(1).map((crumb, idx) => (
              <circle
                key={`${crumb.timestamp}-${idx}`}
                cx={crumb.x}
                cy={crumb.y}
                r={3}
                fill="#4da6ff"
                opacity={Math.max(0.2, 0.75 - idx * 0.1)}
              />
            ))}

            {/* Route Waypoints */}
            {projectedMap.waypointsProjected.map((wp, idx) => {
              const isDestination =
                idx === projectedMap.waypointsProjected.length - 1;
              const isSelected = selectedWaypoint?.id === wp.id;

              return (
                <g
                  key={wp.id}
                  onClick={() => setSelectedWaypoint(wp)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={wp.x}
                    cy={wp.y}
                    r={isDestination ? 8 : 6}
                    fill={
                      isDestination
                        ? telemetry.shipmentPhase === 'DELIVERED'
                          ? '#10b981'
                          : '#0f172a'
                        : wp.reached
                          ? '#0055ff'
                          : '#0f172a'
                    }
                    stroke={
                      isSelected
                        ? '#ffffff'
                        : isDestination
                          ? '#10b981'
                          : wp.reached
                            ? '#60a5fa'
                            : '#475569'
                    }
                    strokeWidth={isSelected ? 2.5 : 2}
                  />
                  <text
                    x={wp.x}
                    y={idx % 2 === 0 ? wp.y - 13 : wp.y + 18}
                    textAnchor="middle"
                    fill={wp.reached || isDestination ? '#e2e8f0' : '#64748b'}
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {wp.name}
                  </text>
                </g>
              );
            })}

            {/* Live Courier Vehicle GPS Beacon */}
            <g
              transform={`translate(${projectedMap.vehiclePos.x}, ${projectedMap.vehiclePos.y})`}
              style={{ transition: 'transform 500ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            >
              {telemetry.isActiveShipment && isLivePolling && (
                <circle
                  cx={0}
                  cy={0}
                  r={18}
                  fill="rgba(0, 85, 255, 0.22)"
                  className="animate-ping"
                />
              )}
              <circle
                cx={0}
                cy={0}
                r={10}
                fill="rgba(0, 85, 255, 0.35)"
              />
              <circle
                cx={0}
                cy={0}
                r={5.5}
                fill={telemetry.shipmentPhase === 'DELIVERED' ? '#10b981' : '#ffffff'}
                stroke="#0055ff"
                strokeWidth="2.5"
              />
              {telemetry.isActiveShipment && (
                <g transform={`rotate(${telemetry.headingDegrees})`}>
                  <path d="M 0 -13 L 4 -6 L -4 -6 Z" fill="#60a5fa" />
                </g>
              )}
            </g>
          </svg>

          {/* Subtle Map Overlay Coordinates */}
          <div className="px-4 py-2.5 bg-slate-950/90 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <div className="flex items-center gap-2 text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-[#4da6ff] shrink-0" />
              <span>
                {telemetry.latitude.toFixed(5)}° N, {telemetry.longitude.toFixed(5)}° E
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-400">±{telemetry.accuracyMeters}m GPS</span>
            </div>

            {selectedWaypoint ? (
              <div className="text-slate-300 flex items-center gap-2">
                <span>
                  Waypoint: <strong className="text-white">{selectedWaypoint.name}</strong> ({selectedWaypoint.hub})
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedWaypoint(null)}
                  className="text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            ) : (
              <div className="text-slate-400">
                Signal: <span className="text-emerald-400 font-semibold">{telemetry.signalStrength}</span>
                <span className="text-slate-600 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>Updated {telemetry.lastPingDisplay}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Telemetry Readout Grid */}
      <div className="p-4 sm:p-5 space-y-5">
        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="text-slate-400">
              Route Progress: <strong className="text-white">{telemetry.progressPercent}%</strong>
            </span>
            <span className="text-slate-300">
              {telemetry.distanceCoveredKm} km covered ·{' '}
              <strong className="text-[#4da6ff]">{telemetry.distanceRemainingKm} km remaining</strong>
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                telemetry.shipmentPhase === 'DELIVERED' ? 'bg-emerald-500' : 'bg-[#0055ff]'
              }`}
              style={{ width: `${telemetry.progressPercent}%` }}
            />
          </div>
        </div>

        {/* Key GPS Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1 border-t border-slate-800/80">
          <div className="pt-3 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-[#4da6ff]" />
              <span>Current Location</span>
            </div>
            <div className="text-sm font-semibold text-white">
              {telemetry.streetCorridor}
            </div>
            <div className="text-xs text-slate-400">
              {telemetry.nearestHub} · {telemetry.district}
            </div>
          </div>

          <div className="pt-3 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#4da6ff]" />
              <span>Velocity & Heading</span>
            </div>
            <div className="text-sm font-semibold text-white font-mono tabular-nums">
              {telemetry.speedKmh} km/h · {telemetry.headingCardinal} ({telemetry.headingDegrees}°)
            </div>
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              Altitude {telemetry.altitudeMeters}m ASL
            </div>
          </div>

          <div className="pt-3 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Estimated Arrival</span>
            </div>
            <div className="text-sm font-semibold text-emerald-400 font-mono tabular-nums">
              {telemetry.etaFormatted}
            </div>
            <div className="text-xs text-slate-400 truncate" title={telemetry.destination}>
              To: {telemetry.destination}
            </div>
          </div>

          <div className="pt-3 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#4da6ff]" />
              <span>Assigned Courier</span>
            </div>
            <div className="text-sm font-semibold text-white">
              {telemetry.courierName}
            </div>
            <a
              href={`tel:${telemetry.courierPhone.replace(/\s+/g, '')}`}
              className="text-xs text-[#4da6ff] hover:underline font-mono inline-flex items-center gap-1"
            >
              <Phone className="w-3 h-3" />
              <span>{telemetry.courierPhone}</span>
            </a>
          </div>
        </div>

        {/* Recent Live GPS Coordinate Pings */}
        {telemetry.recentBreadcrumbs.length > 0 && (
          <div className="pt-4 border-t border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">
                Recent GPS Coordinate Pings
              </span>
              <span className="font-mono text-slate-500 tabular-nums">
                Last {telemetry.recentBreadcrumbs.length} telemetry frames
              </span>
            </div>

            <div className="divide-y divide-slate-800/70 border border-slate-800 bg-slate-900/40">
              {telemetry.recentBreadcrumbs.slice(0, 4).map((point, idx) => (
                <div
                  key={`${point.timestamp}-${idx}`}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums"
                >
                  <div className="flex items-center gap-2 text-slate-200">
                    <span className="text-slate-500">#{idx + 1}</span>
                    <span>
                      {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
                    </span>
                    {point.streetCorridor && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-400 font-sans">
                          {point.streetCorridor}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-slate-400">
                    {typeof point.speedKmh === 'number' && (
                      <span>{point.speedKmh} km/h</span>
                    )}
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>{point.timestamp}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
