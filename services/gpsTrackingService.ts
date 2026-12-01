import { LiveGpsTelemetry, Order } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '';

// Client-side fallback state in case backend API is temporarily unreachable
const fallbackProgressMap = new Map<string, number>();

export async function fetchLiveGpsTelemetry(
  order: Partial<Order> & { id: string },
  options: { advance?: boolean; reset?: boolean } = {}
): Promise<LiveGpsTelemetry> {
  try {
    const params = new URLSearchParams({
      status: order.status || 'SHIPPED',
      shippingAddress: order.shippingAddress || 'Dhaka, Bangladesh',
      trackingNumber: order.trackingNumber || '',
      carrierProvider: order.trackingProvider || 'Steadfast Courier',
      advance: options.advance ? 'true' : 'false',
      reset: options.reset ? 'true' : 'false'
    });

    const res = await fetch(
      `${API_BASE}/api/tracking/gps/${encodeURIComponent(order.id)}?${params.toString()}`
    );

    if (res.ok) {
      const data = await res.json();
      if (data?.telemetry) {
        return data.telemetry as LiveGpsTelemetry;
      }
    }
  } catch (err) {
    console.debug('Mock GPS API unreachable, using client fallback:', err);
  }

  return createClientFallbackGpsTelemetry(order, options);
}

export async function pingLiveGpsTelemetry(
  order: Partial<Order> & { id: string },
  reset: boolean = false
): Promise<LiveGpsTelemetry> {
  try {
    const res = await fetch(
      `${API_BASE}/api/tracking/gps/${encodeURIComponent(order.id)}/ping`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: order.status || 'SHIPPED',
          shippingAddress: order.shippingAddress || 'Dhaka, Bangladesh',
          trackingNumber: order.trackingNumber || '',
          carrierProvider: order.trackingProvider || 'Steadfast Courier',
          reset
        })
      }
    );

    if (res.ok) {
      const data = await res.json();
      if (data?.telemetry) {
        return data.telemetry as LiveGpsTelemetry;
      }
    }
  } catch (err) {
    console.debug('Mock GPS ping endpoint unreachable, using client fallback:', err);
  }

  return createClientFallbackGpsTelemetry(order, { advance: true, reset });
}

function createClientFallbackGpsTelemetry(
  order: Partial<Order> & { id: string },
  options: { advance?: boolean; reset?: boolean }
): LiveGpsTelemetry {
  const normalizedStatus = (order.status || 'PENDING').toUpperCase();
  const isDelivered = normalizedStatus === 'DELIVERED';
  const isCancelled = normalizedStatus === 'CANCELLED';
  const isActiveShipment = !isDelivered && !isCancelled;

  let progress = fallbackProgressMap.get(order.id);
  if (progress === undefined || options.reset) {
    progress = isDelivered ? 1 : isCancelled ? 0 : normalizedStatus === 'SHIPPED' ? 0.58 : 0.22;
  } else if (isActiveShipment) {
    progress += options.advance ? 0.05 : 0.018;
    if (progress > 0.96) progress = 0.25;
  }
  fallbackProgressMap.set(order.id, progress);

  const waypoints = [
    {
      id: 'WP-1',
      name: 'Tejgaon Central Hub',
      hub: 'StreetThreadX Fulfillment Depot',
      latitude: 23.7597,
      longitude: 90.3925,
      reached: true,
      etaOffsetMinutes: 0
    },
    {
      id: 'WP-2',
      name: 'Hatirjheel Link',
      hub: 'Central Express Relay',
      latitude: 23.7695,
      longitude: 90.4024,
      reached: progress >= 0.25,
      etaOffsetMinutes: 12
    },
    {
      id: 'WP-3',
      name: 'Gulshan 1 Circle',
      hub: 'Metro Core Hub',
      latitude: 23.7808,
      longitude: 90.4161,
      reached: progress >= 0.5,
      etaOffsetMinutes: 8
    },
    {
      id: 'WP-4',
      name: 'Banani Road 11',
      hub: 'Last-Mile Courier Van Relay',
      latitude: 23.7937,
      longitude: 90.4066,
      reached: progress >= 0.75,
      etaOffsetMinutes: 4
    },
    {
      id: 'WP-5',
      name: 'Destination Drop Zone',
      hub: order.shippingAddress || 'Dhaka Drop Point',
      latitude: 23.8021,
      longitude: 90.4148,
      reached: isDelivered,
      etaOffsetMinutes: 0
    }
  ];

  const segCount = waypoints.length - 1;
  const scaled = Math.min(segCount, Math.max(0, progress * segCount));
  const segIndex = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - segIndex;
  const start = waypoints[segIndex];
  const end = waypoints[segIndex + 1];

  const latitude = Number((start.latitude + (end.latitude - start.latitude) * localT).toFixed(6));
  const longitude = Number((start.longitude + (end.longitude - start.longitude) * localT).toFixed(6));
  const progressPercent = Math.round(progress * 100);
  const totalDistanceKm = 18.4;
  const distanceCoveredKm = Number(((totalDistanceKm * progressPercent) / 100).toFixed(1));
  const distanceRemainingKm = Math.max(0, Number((totalDistanceKm - distanceCoveredKm).toFixed(1)));
  const speedKmh = isActiveShipment ? 36 : 0;
  const etaMinutes = isActiveShipment ? Math.max(4, Math.round((distanceRemainingKm / 32) * 60)) : 0;
  const now = new Date();
  const lastPingDisplay = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  return {
    orderId: order.id,
    trackingNumber: order.trackingNumber || `STF-${order.id.slice(-6).toUpperCase()}-GPS`,
    carrierName: order.trackingProvider || 'Steadfast Courier',
    carrierCode: 'STF',
    vehicleId: 'STF-VAN-DH-892',
    courierName: 'Kazi Tanvir Hasan',
    courierPhone: '+880 1712-449821',
    shipmentPhase: isDelivered
      ? 'DELIVERED'
      : isCancelled
        ? 'CANCELLED'
        : progressPercent >= 78
          ? 'OUT_FOR_DELIVERY'
          : 'IN_TRANSIT',
    isActiveShipment,
    latitude,
    longitude,
    speedKmh,
    headingDegrees: isActiveShipment ? 42 : 0,
    headingCardinal: isActiveShipment ? 'NE' : 'STOP',
    accuracyMeters: 4.1,
    altitudeMeters: 34,
    streetCorridor: localT >= 0.5 ? end.name : start.name,
    district: 'Dhaka',
    nearestHub: localT >= 0.5 ? end.hub : start.hub,
    origin: 'Tejgaon Central Hub',
    destination: order.shippingAddress || 'Dhaka, Bangladesh',
    progressPercent,
    totalDistanceKm,
    distanceCoveredKm,
    distanceRemainingKm,
    etaMinutes,
    etaFormatted: isDelivered ? 'Delivered' : isCancelled ? 'Cancelled' : `${etaMinutes} mins`,
    signalStrength: 'EXCELLENT',
    lastPingIso: now.toISOString(),
    lastPingDisplay,
    nextUpdateInSeconds: isActiveShipment ? 3 : 0,
    routeWaypoints: waypoints,
    recentBreadcrumbs: [
      {
        latitude,
        longitude,
        timestamp: lastPingDisplay,
        speedKmh,
        streetCorridor: localT >= 0.5 ? end.name : start.name
      }
    ],
    apiLatencyMs: 12,
    source: 'CLIENT_FALLBACK'
  };
}
